"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLiveViewer } from "@/lib/viewer";
import { listUnits } from "@/lib/catalog";
import {
  RecipeError,
  addMissingToShopping,
  addWeekMissingToShopping,
  cookRecipe,
  createRecipe,
  deleteRecipe,
  saveFoodPreferences,
  setMealPlanEntry,
  updateRecipe,
  type IngredientInput,
  type Kashrut,
  type Meal,
  type RecipeInput,
} from "@/lib/recipes";
import { RecipeImportError, importRecipeFromUrl, parseRecipeText } from "@/lib/recipe-import";

export interface RecipeActionResult {
  ok: boolean;
  message: string;
  id?: string;
  draft?: string;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
function num(fd: FormData, k: string): number | null {
  const v = str(fd, k).replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fail(err: unknown): RecipeActionResult {
  if (err instanceof RecipeError || err instanceof RecipeImportError) return { ok: false, message: err.message };
  console.error("[stocking] recipe action failed", err);
  return { ok: false, message: "משהו השתבש, נסו שוב" };
}

async function readRecipeForm(householdId: string, fd: FormData): Promise<RecipeInput> {
  let ingredients: IngredientInput[] = [];
  try {
    const raw = JSON.parse(str(fd, "ingredients") || "[]") as IngredientInput[];
    if (Array.isArray(raw)) ingredients = raw;
  } catch {
    throw new RecipeError("רשימת המצרכים לא תקינה");
  }
  void householdId;
  const kashrut = str(fd, "kashrut");
  return {
    title: str(fd, "title"),
    description: str(fd, "description") || null,
    instructions: String(fd.get("instructions") ?? ""),
    servings: num(fd, "servings"),
    prepMinutes: num(fd, "prepMinutes"),
    imageUrl: str(fd, "imageUrl") || null,
    sourceUrl: str(fd, "sourceUrl") || null,
    tags: str(fd, "tags").split(",").map((t) => t.trim()).filter(Boolean),
    emoji: str(fd, "emoji") || null,
    kashrut: (["meat", "dairy", "pareve"].includes(kashrut) ? kashrut : "unknown") as Kashrut,
    vegetarian: fd.get("vegetarian") === "1",
    vegan: fd.get("vegan") === "1",
    allergens: fd.getAll("allergens").map(String),
    ingredients,
  };
}

export async function saveRecipeAction(_prev: RecipeActionResult | null, fd: FormData): Promise<RecipeActionResult> {
  const v = await requireLiveViewer();
  let id = str(fd, "id");
  try {
    const input = await readRecipeForm(v.household.id, fd);
    if (id) await updateRecipe(v.household.id, id, input);
    else id = (await createRecipe(v.household.id, input)).id;
  } catch (err) {
    return fail(err);
  }
  revalidatePath("/", "layout");
  redirect("/recipes/" + id);
}

export async function deleteRecipeAction(fd: FormData) {
  const v = await requireLiveViewer();
  await deleteRecipe(v.household.id, str(fd, "id"));
  revalidatePath("/", "layout");
  redirect("/recipes");
}

async function unitMapper(householdId: string) {
  const units = await listUnits(householdId);
  return (name: string | null | undefined) => {
    if (!name) return null;
    return units.find((u) => u.name === name || u.pluralName === name)?.id ?? null;
  };
}

/** Reads a link or pasted text and returns a draft (JSON) for the recipe form; nothing is saved yet. */
export async function importRecipeAction(_prev: RecipeActionResult | null, fd: FormData): Promise<RecipeActionResult> {
  const v = await requireLiveViewer();
  try {
    const url = str(fd, "url");
    const text = String(fd.get("text") ?? "").trim();
    if (!url && !text) {
      if (fd.get("file") instanceof File && (fd.get("file") as File).size > 0) {
        return { ok: false, message: "ייבוא מתכון מצילום או מתמונה דורש ספק AI שעדיין לא הוגדר. אפשר להדביק את טקסט המתכון במקום." };
      }
      return { ok: false, message: "הדביקו קישור או טקסט של מתכון" };
    }
    const imported = url ? await importRecipeFromUrl(url) : parseRecipeText(text);
    const unitId = await unitMapper(v.household.id);
    const draft = {
      ...imported,
      ingredients: imported.ingredients.map((i) => ({ ...i, unitId: unitId((i as { unitName?: string | null }).unitName) })),
    };
    return { ok: true, message: "המתכון נקרא. בדקו ותקנו לפני שמירה.", draft: JSON.stringify(draft) };
  } catch (err) {
    return fail(err);
  }
}

async function run(fn: (householdId: string, userId: string) => Promise<string>): Promise<RecipeActionResult> {
  const v = await requireLiveViewer();
  try {
    const message = await fn(v.household.id, v.userId);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    return fail(err);
  }
}

export async function addMissingAction(fd: FormData) {
  return run(async (h) => {
    const r = await addMissingToShopping(h, str(fd, "recipeId"), { servings: num(fd, "servings") });
    return r.added ? r.added + " מצרכים חסרים נוספו ל" + r.listName : "כל המצרכים כבר יש בבית 🎉";
  });
}

export async function cookRecipeAction(fd: FormData) {
  return run(async (h, u) => {
    const r = await cookRecipe(h, str(fd, "recipeId"), u, num(fd, "servings"));
    return r.used ? "בתיאבון! עודכנו " + r.used + " מצרכים במלאי" : "לא נמצאו מצרכים מקושרים לעדכון במלאי";
  });
}

export async function setMealAction(fd: FormData) {
  return run(async (h) => {
    const meal = str(fd, "meal") as Meal;
    const recipeId = str(fd, "recipeId") || null;
    await setMealPlanEntry(h, { date: str(fd, "date"), meal, recipeId, title: str(fd, "title") || null, servings: num(fd, "servings") });
    return recipeId || str(fd, "title") ? "התפריט עודכן" : "הארוחה הוסרה מהתפריט";
  });
}

export async function addWeekMissingAction(fd: FormData) {
  return run(async (h) => {
    const r = await addWeekMissingToShopping(h, str(fd, "start"));
    if (!r.planned) return "אין מתכונים בתפריט של השבוע";
    return r.added ? r.added + " מצרכים חסרים לשבוע נוספו ל" + r.listName : "יש בבית את כל המצרכים לשבוע 🎉";
  });
}

export async function saveFoodPreferencesAction(fd: FormData) {
  return run(async (h) => {
    await saveFoodPreferences(h, {
      kosherOnly: fd.get("kosherOnly") === "1",
      vegetarian: fd.get("vegetarian") === "1",
      vegan: fd.get("vegan") === "1",
      avoidAllergens: fd.getAll("avoidAllergens").map(String),
    });
    return "העדפות התזונה נשמרו";
  });
}
