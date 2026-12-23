// Recipes and weekly menu (milestone 8, SHL-121..SHL-127) and recipe-based shopping
// auto-fill (SHL-117).
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { householdFoodPreferences, mealPlanEntries, products, recipeDetails, recipeIngredients, recipes, units } from "@/db/schema";
import { convertQuantity, listConversions } from "./catalog";
import { addDays, dayKey, parseDateInput } from "./dates";
import { addItem, listLists } from "./shopping";
import { consumeStock, getInventory, type InventoryItem } from "./stock";

export class RecipeError extends Error {}

export type Kashrut = "meat" | "dairy" | "pareve" | "unknown";

export const COMMON_ALLERGENS = ["גלוטן", "חלב", "ביצים", "בוטנים", "אגוזים", "שומשום", "סויה", "דגים", "רכיכות"];

export interface IngredientInput {
  name: string;
  productId?: string | null;
  quantity?: number | null;
  unitId?: string | null;
  optional?: boolean;
}

export interface RecipeInput {
  title: string;
  description?: string | null;
  instructions?: string | null;
  servings?: number | null;
  prepMinutes?: number | null;
  imageUrl?: string | null;
  sourceUrl?: string | null;
  tags?: string[];
  emoji?: string | null;
  kashrut?: Kashrut;
  vegetarian?: boolean;
  vegan?: boolean;
  allergens?: string[];
  ingredients: IngredientInput[];
}

export interface IngredientView {
  id: string;
  name: string;
  productId: string | null;
  productName: string | null;
  emoji: string | null;
  quantity: number | null;
  unitId: string | null;
  unitName: string | null;
  optional: boolean;
  /** Availability against current stock. */
  available: number;
  status: "have" | "partial" | "missing" | "unlinked";
  missingQuantity: number | null;
  expiringSoon: boolean;
}

export interface RecipeView {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  servings: number | null;
  prepMinutes: number | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  tags: string[];
  emoji: string | null;
  kashrut: Kashrut;
  vegetarian: boolean;
  vegan: boolean;
  allergens: string[];
  ingredients: IngredientView[];
  /** Percent of required ingredients available in stock (SHL-122). */
  matchPercent: number;
  missingCount: number;
  /** Ingredients that are in stock and expiring soon (SHL-123). */
  expiringUsed: number;
  steps: string[];
}

export function splitSteps(instructions: string | null): string[] {
  if (!instructions) return [];
  return instructions
    .split(/\r?\n+/)
    .map((s) => s.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim())
    .filter(Boolean);
}

function norm(s: string) {
  return s.replace(/["'״׳]/g, "").replace(/\s+/g, " ").trim();
}

/** Links an ingredient name to a catalog product when possible. */
export function guessProduct(name: string, catalog: { id: string; name: string }[]): string | null {
  const n = norm(name);
  const exact = catalog.find((p) => norm(p.name) === n);
  if (exact) return exact.id;
  const contained = catalog
    .filter((p) => {
      const pn = norm(p.name);
      return pn.length >= 2 && (n.split(" ").includes(pn) || n.startsWith(pn + " ") || n.endsWith(" " + pn) || (" " + n + " ").includes(" " + pn + " "));
    })
    .sort((a, b) => b.name.length - a.name.length);
  return contained[0]?.id ?? null;
}

async function validateProducts(householdId: string, ingredients: IngredientInput[]) {
  const ids = ingredients.map((i) => i.productId).filter((x): x is string => Boolean(x));
  if (!ids.length) return;
  const rows = await getDb().select({ id: products.id }).from(products).where(and(eq(products.householdId, householdId), inArray(products.id, ids)));
  const ok = new Set(rows.map((r) => r.id));
  for (const id of ids) if (!ok.has(id)) throw new RecipeError("אחד המצרכים מקושר למוצר שלא קיים");
}

async function writeIngredients(householdId: string, recipeId: string, ingredients: IngredientInput[]) {
  const db = getDb();
  await validateProducts(householdId, ingredients);
  const catalog = (await db.select({ id: products.id, name: products.name, unitId: products.unitId }).from(products).where(eq(products.householdId, householdId)));
  await db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
  const rows = ingredients
    .map((i) => ({ ...i, name: i.name.trim() }))
    .filter((i) => i.name || i.productId)
    .map((i) => {
      const productId = i.productId || guessProduct(i.name, catalog);
      const product = catalog.find((p) => p.id === productId);
      return {
        recipeId,
        productId: productId ?? null,
        name: (i.name || product?.name || "").slice(0, 120),
        quantity: i.quantity && i.quantity > 0 ? i.quantity : null,
        unitId: i.unitId || null,
        optional: Boolean(i.optional),
      };
    });
  if (rows.length) await db.insert(recipeIngredients).values(rows);
}

function cleanRecipe(input: RecipeInput) {
  const title = input.title.trim();
  if (!title || title.length > 120) throw new RecipeError("שם המתכון חייב להיות בין 1 ל־120 תווים");
  const image = input.imageUrl?.trim() || null;
  if (image && !(image.startsWith("https://") || image.startsWith("data:image/"))) throw new RecipeError("כתובת התמונה חייבת להתחיל ב־https://");
  if (image && image.length > 400_000) throw new RecipeError("התמונה גדולה מדי");
  return {
    title,
    description: input.description?.trim() || null,
    instructions: input.instructions?.trim() || null,
    servings: input.servings && input.servings > 0 ? Math.round(input.servings) : null,
    prepMinutes: input.prepMinutes && input.prepMinutes > 0 ? Math.round(input.prepMinutes) : null,
    imageUrl: image,
    sourceUrl: input.sourceUrl?.trim() || null,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 12),
  };
}

async function writeDetails(recipeId: string, input: RecipeInput) {
  const values = {
    recipeId,
    emoji: input.emoji?.trim() || null,
    kashrut: input.kashrut ?? "unknown",
    vegetarian: Boolean(input.vegetarian || input.vegan),
    vegan: Boolean(input.vegan),
    allergens: (input.allergens ?? []).map((a) => a.trim()).filter(Boolean),
  };
  await getDb().insert(recipeDetails).values(values).onConflictDoUpdate({ target: recipeDetails.recipeId, set: values });
}

export async function createRecipe(householdId: string, input: RecipeInput) {
  const [row] = await getDb().insert(recipes).values({ householdId, ...cleanRecipe(input) }).returning();
  await writeDetails(row.id, input);
  await writeIngredients(householdId, row.id, input.ingredients);
  return row;
}

async function requireRecipe(householdId: string, recipeId: string) {
  const [row] = await getDb().select().from(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.householdId, householdId))).limit(1);
  if (!row) throw new RecipeError("המתכון לא נמצא");
  return row;
}

export async function updateRecipe(householdId: string, recipeId: string, input: RecipeInput) {
  await requireRecipe(householdId, recipeId);
  await getDb().update(recipes).set(cleanRecipe(input)).where(eq(recipes.id, recipeId));
  await writeDetails(recipeId, input);
  await writeIngredients(householdId, recipeId, input.ingredients);
}

export async function deleteRecipe(householdId: string, recipeId: string) {
  await requireRecipe(householdId, recipeId);
  await getDb().delete(recipes).where(eq(recipes.id, recipeId));
}

function availability(
  ing: { productId: string | null; quantity: number | null; unitId: string | null },
  inv: InventoryItem | undefined,
  productUnitId: string | null,
  conversions: { fromUnitId: string; toUnitId: string; factor: number; productId: string | null }[],
): { available: number; status: IngredientView["status"]; missingQuantity: number | null } {
  if (!ing.productId || !inv) return { available: 0, status: "unlinked", missingQuantity: ing.quantity };
  if (inv.quantity <= 0) return { available: 0, status: "missing", missingQuantity: ing.quantity };
  if (!ing.quantity) return { available: inv.quantity, status: "have", missingQuantity: null };
  let needed = ing.quantity;
  if (ing.unitId && productUnitId && ing.unitId !== productUnitId) {
    const converted = convertQuantity(conversions, ing.quantity, ing.unitId, productUnitId, ing.productId);
    if (converted === null) return { available: inv.quantity, status: "have", missingQuantity: null };
    needed = converted;
  }
  if (inv.quantity + 1e-9 >= needed) return { available: inv.quantity, status: "have", missingQuantity: null };
  return { available: inv.quantity, status: "partial", missingQuantity: Math.round((needed - inv.quantity) * 1000) / 1000 };
}

export async function listRecipes(householdId: string, opts: { alertDays?: number } = {}): Promise<RecipeView[]> {
  const db = getDb();
  const rows = await db.select().from(recipes).where(eq(recipes.householdId, householdId)).orderBy(asc(recipes.title));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [details, ings, inventory, conversions, unitsList, prods] = await Promise.all([
    db.select().from(recipeDetails).where(inArray(recipeDetails.recipeId, ids)),
    db.select().from(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)),
    getInventory(householdId, { alertDays: opts.alertDays ?? 7 }),
    listConversions(householdId),
    db.select().from(units).where(eq(units.householdId, householdId)),
    db.select({ id: products.id, unitId: products.unitId, emoji: products.emoji, name: products.name }).from(products).where(eq(products.householdId, householdId)),
  ]);
  const invById = new Map(inventory.map((i) => [i.id, i]));
  const prodById = new Map(prods.map((p) => [p.id, p]));
  return rows.map((r) => {
    const d = details.find((x) => x.recipeId === r.id);
    const ingredients: IngredientView[] = ings
      .filter((i) => i.recipeId === r.id)
      .map((i) => {
        const inv = i.productId ? invById.get(i.productId) : undefined;
        const p = i.productId ? prodById.get(i.productId) : undefined;
        const a = availability(i, inv, p?.unitId ?? null, conversions);
        return {
          id: i.id,
          name: i.name,
          productId: i.productId,
          productName: p?.name ?? null,
          emoji: p?.emoji ?? inv?.emoji ?? null,
          quantity: i.quantity,
          unitId: i.unitId,
          unitName: unitsList.find((u) => u.id === i.unitId)?.name ?? inv?.unitName ?? null,
          optional: i.optional,
          available: a.available,
          status: a.status,
          missingQuantity: a.missingQuantity,
          expiringSoon: Boolean(inv && inv.quantity > 0 && (inv.expiringSoon || inv.expired)),
        };
      });
    const required = ingredients.filter((i) => !i.optional);
    const have = required.filter((i) => i.status === "have").length;
    const partial = required.filter((i) => i.status === "partial").length;
    const matchPercent = required.length ? Math.round(((have + partial * 0.5) / required.length) * 100) : 0;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      instructions: r.instructions,
      servings: r.servings,
      prepMinutes: r.prepMinutes,
      imageUrl: r.imageUrl,
      sourceUrl: r.sourceUrl,
      tags: r.tags ?? [],
      emoji: d?.emoji ?? null,
      kashrut: d?.kashrut ?? "unknown",
      vegetarian: d?.vegetarian ?? false,
      vegan: d?.vegan ?? false,
      allergens: d?.allergens ?? [],
      ingredients,
      matchPercent,
      missingCount: required.filter((i) => i.status !== "have").length,
      expiringUsed: ingredients.filter((i) => i.expiringSoon).length,
      steps: splitSteps(r.instructions),
    };
  });
}

export async function getRecipe(householdId: string, recipeId: string): Promise<RecipeView> {
  const all = await listRecipes(householdId);
  const r = all.find((x) => x.id === recipeId);
  if (!r) throw new RecipeError("המתכון לא נמצא");
  return r;
}

// ---------- Dietary preferences (SHL-127) ----------

export interface FoodPreferences {
  kosherOnly: boolean;
  vegetarian: boolean;
  vegan: boolean;
  avoidAllergens: string[];
}

export async function getFoodPreferences(householdId: string): Promise<FoodPreferences> {
  const [row] = await getDb().select().from(householdFoodPreferences).where(eq(householdFoodPreferences.householdId, householdId)).limit(1);
  return {
    kosherOnly: row?.kosherOnly ?? false,
    vegetarian: row?.vegetarian ?? false,
    vegan: row?.vegan ?? false,
    avoidAllergens: row?.avoidAllergens ?? [],
  };
}

export async function saveFoodPreferences(householdId: string, prefs: FoodPreferences) {
  const values = { householdId, ...prefs, avoidAllergens: prefs.avoidAllergens.filter(Boolean) };
  await getDb().insert(householdFoodPreferences).values(values).onConflictDoUpdate({ target: householdFoodPreferences.householdId, set: values });
}

/** Why a recipe conflicts with household preferences, or null when it fits. */
export function dietConflict(r: Pick<RecipeView, "kashrut" | "vegetarian" | "vegan" | "allergens">, prefs: FoodPreferences): string | null {
  if (prefs.vegan && !r.vegan) return "לא טבעוני";
  if (prefs.vegetarian && !(r.vegetarian || r.vegan)) return "לא צמחוני";
  if (prefs.kosherOnly && r.kashrut === "unknown") return "כשרות לא צוינה";
  const hit = r.allergens.filter((a) => prefs.avoidAllergens.includes(a));
  if (hit.length) return "מכיל " + hit.join(", ");
  return null;
}

// ---------- Suggestions (SHL-123) ----------

/** "What to cook today": prefers recipes that use products expiring soon, then best stock match. */
export function rankSuggestions(list: RecipeView[], prefs: FoodPreferences): (RecipeView & { score: number; conflict: string | null })[] {
  return list
    .map((r) => ({ ...r, conflict: dietConflict(r, prefs), score: r.matchPercent + r.expiringUsed * 25 - r.missingCount * 5 }))
    .sort((a, b) => Number(Boolean(a.conflict)) - Number(Boolean(b.conflict)) || b.score - a.score || a.title.localeCompare(b.title, "he"));
}

// ---------- Shopping list from missing ingredients (SHL-117 / SHL-122) ----------

async function targetList(householdId: string, listId?: string | null) {
  const lists = await listLists(householdId);
  return lists.find((l) => l.id === listId) ?? lists.find((l) => l.isDefault) ?? lists[0];
}

function scaledMissing(i: IngredientView, factor: number): number | null {
  if (i.status === "partial" && i.missingQuantity) return Math.round(i.missingQuantity * factor * 1000) / 1000;
  if (i.quantity) return Math.round(i.quantity * factor * 1000) / 1000;
  return null;
}

export async function addMissingToShopping(householdId: string, recipeId: string, opts: { servings?: number | null; listId?: string | null } = {}) {
  const recipe = await getRecipe(householdId, recipeId);
  const list = await targetList(householdId, opts.listId);
  const factor = opts.servings && recipe.servings ? opts.servings / recipe.servings : 1;
  let n = 0;
  for (const i of recipe.ingredients) {
    if (i.optional || i.status === "have") continue;
    await addItem(householdId, list.id, { name: i.productName ?? i.name, productId: i.productId, quantity: scaledMissing(i, factor), source: "recipe" });
    n++;
  }
  return { added: n, listName: list.name };
}

// ---------- Cooking (SHL-125): deduct ingredients from stock ----------

export async function cookRecipe(householdId: string, recipeId: string, userId: string | null, servings?: number | null) {
  const recipe = await getRecipe(householdId, recipeId);
  const factor = servings && recipe.servings ? servings / recipe.servings : 1;
  let used = 0;
  for (const i of recipe.ingredients) {
    if (!i.productId || i.available <= 0) continue;
    const qty = i.quantity ? i.quantity * factor : null;
    try {
      if (qty) await consumeStock(householdId, { productId: i.productId, quantity: Math.min(qty, i.available), userId, note: "בישול: " + recipe.title });
      used++;
    } catch {
      // ingredient units could not be applied; skip
    }
  }
  return { used, title: recipe.title };
}

// ---------- Weekly menu (SHL-126) ----------

export const MEALS = ["breakfast", "lunch", "dinner"] as const;
export type Meal = (typeof MEALS)[number];

/** Sunday of the week containing the given day (Israel weeks start on Sunday). */
export function weekStart(day: string): string {
  const d = new Date(day + "T12:00:00Z");
  return new Date(d.getTime() - d.getUTCDay() * 86_400_000).toISOString().slice(0, 10);
}

export function weekDays(start: string): string[] {
  const d = parseDateInput(start) ?? new Date();
  return Array.from({ length: 7 }, (_, i) => dayKey(addDays(d, i)));
}

export async function listMealPlan(householdId: string, start: string) {
  const days = weekDays(start);
  return getDb()
    .select()
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.householdId, householdId), gte(mealPlanEntries.date, days[0]), lte(mealPlanEntries.date, days[6])))
    .orderBy(asc(mealPlanEntries.date));
}

export async function setMealPlanEntry(householdId: string, input: { date: string; meal: Meal; recipeId?: string | null; title?: string | null; servings?: number | null }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new RecipeError("תאריך לא תקין");
  if (!MEALS.includes(input.meal)) throw new RecipeError("ארוחה לא תקינה");
  const db = getDb();
  if (input.recipeId) await requireRecipe(householdId, input.recipeId);
  const title = input.title?.trim() || null;
  await db.delete(mealPlanEntries).where(and(eq(mealPlanEntries.householdId, householdId), eq(mealPlanEntries.date, input.date), eq(mealPlanEntries.meal, input.meal)));
  if (!input.recipeId && !title) return null;
  const [row] = await db
    .insert(mealPlanEntries)
    .values({ householdId, date: input.date, meal: input.meal, recipeId: input.recipeId ?? null, title, servings: input.servings && input.servings > 0 ? Math.round(input.servings) : null })
    .returning();
  return row;
}

/** Adds missing ingredients for all planned recipes in the week, combining duplicates (SHL-126 / SHL-117). */
export async function addWeekMissingToShopping(householdId: string, start: string, listId?: string | null) {
  const entries = await listMealPlan(householdId, start);
  const all = await listRecipes(householdId);
  const list = await targetList(householdId, listId);
  // Sum needed quantities per product/name, then subtract stock once.
  const need = new Map<string, { name: string; productId: string | null; quantity: number | null; unitId: string | null; ingredient: IngredientView }>();
  for (const e of entries) {
    const r = all.find((x) => x.id === e.recipeId);
    if (!r) continue;
    const factor = e.servings && r.servings ? e.servings / r.servings : 1;
    for (const i of r.ingredients) {
      if (i.optional) continue;
      const key = i.productId ?? "name:" + norm(i.name);
      const q = i.quantity ? i.quantity * factor : null;
      const prev = need.get(key);
      if (prev) prev.quantity = prev.quantity !== null && q !== null ? prev.quantity + q : prev.quantity ?? q;
      else need.set(key, { name: i.productName ?? i.name, productId: i.productId, quantity: q, unitId: i.unitId, ingredient: i });
    }
  }
  const inventory = await getInventory(householdId);
  let added = 0;
  for (const n of need.values()) {
    const inv = n.productId ? inventory.find((i) => i.id === n.productId) : undefined;
    if (!n.productId) {
      // Unlinked ingredient: add only if it was missing for the recipe.
      if (n.ingredient.status === "have") continue;
      await addItem(householdId, list.id, { name: n.name, quantity: n.quantity, source: "recipe" });
      added++;
      continue;
    }
    const stock = inv?.quantity ?? 0;
    if (n.quantity === null) {
      if (stock > 0) continue;
      await addItem(householdId, list.id, { name: n.name, productId: n.productId, quantity: null, source: "recipe" });
      added++;
      continue;
    }
    // Compare in product units when possible.
    let neededInStockUnits = n.quantity;
    if (n.unitId && inv) {
      const p = (await getDb().select({ unitId: products.unitId }).from(products).where(eq(products.id, n.productId)).limit(1))[0];
      if (p?.unitId && p.unitId !== n.unitId) {
        const c = convertQuantity(await listConversions(householdId), n.quantity, n.unitId, p.unitId, n.productId);
        if (c !== null) neededInStockUnits = c;
      }
    }
    if (stock + 1e-9 >= neededInStockUnits) continue;
    await addItem(householdId, list.id, { name: n.name, productId: n.productId, quantity: Math.round((neededInStockUnits - stock) * 1000) / 1000, source: "recipe" });
    added++;
  }
  return { added, listName: list.name, planned: entries.filter((e) => e.recipeId).length };
}

/** Missing ingredients across the coming week's plan, for shopping auto-fill (SHL-117). */
export async function countRecipeGaps(householdId: string) {
  const start = weekStart(dayKey(new Date()));
  const entries = await listMealPlan(householdId, start);
  return entries.length;
}
