// Shopping lists (milestone 7, SHL-116..SHL-120): shared lists, items, departments,
// auto-fill from low stock / expiring products, shopping mode and finishing a purchase.
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, products, shoppingItems, shoppingLists, stores, units, user } from "@/db/schema";
import { getPriceSummaries } from "./catalog";
import { getInventory } from "./stock";
import { purchaseStock } from "./stock";

export class ShoppingError extends Error {}

const EPS = 1e-9;

export async function listLists(householdId: string) {
  const db = getDb();
  let lists = await db.select().from(shoppingLists).where(eq(shoppingLists.householdId, householdId)).orderBy(asc(shoppingLists.createdAt));
  if (!lists.length) {
    await db.insert(shoppingLists).values({ householdId, name: "קנייה שבועית", isDefault: true });
    lists = await db.select().from(shoppingLists).where(eq(shoppingLists.householdId, householdId)).orderBy(asc(shoppingLists.createdAt));
  }
  const counts = await db
    .select({ listId: shoppingItems.listId, n: sql<number>`count(*)` })
    .from(shoppingItems)
    .where(and(inArray(shoppingItems.listId, lists.map((l) => l.id)), isNull(shoppingItems.checkedAt)))
    .groupBy(shoppingItems.listId);
  const byList = new Map(counts.map((c) => [c.listId, c.n]));
  return lists.map((l) => ({ ...l, openCount: byList.get(l.id) ?? 0 }));
}

export async function createList(householdId: string, name: string) {
  const n = name.trim();
  if (!n || n.length > 40) throw new ShoppingError("שם רשימה לא תקין");
  const [row] = await getDb().insert(shoppingLists).values({ householdId, name: n }).returning();
  return row;
}

export async function deleteList(householdId: string, listId: string) {
  const lists = await listLists(householdId);
  const target = lists.find((l) => l.id === listId);
  if (!target) throw new ShoppingError("הרשימה לא נמצאה");
  if (lists.length <= 1) throw new ShoppingError("אי אפשר למחוק את הרשימה האחרונה");
  await getDb().delete(shoppingLists).where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId)));
}

export async function requireList(householdId: string, listId: string) {
  const [row] = await getDb().select().from(shoppingLists).where(and(eq(shoppingLists.id, listId), eq(shoppingLists.householdId, householdId))).limit(1);
  if (!row) throw new ShoppingError("הרשימה לא נמצאה");
  return row;
}

async function requireItem(householdId: string, itemId: string) {
  const [row] = await getDb()
    .select({ item: shoppingItems })
    .from(shoppingItems)
    .innerJoin(shoppingLists, eq(shoppingLists.id, shoppingItems.listId))
    .where(and(eq(shoppingItems.id, itemId), eq(shoppingLists.householdId, householdId)))
    .limit(1);
  if (!row) throw new ShoppingError("הפריט לא נמצא");
  return row.item;
}

export interface ShoppingItemView {
  id: string;
  listId: string;
  productId: string | null;
  name: string;
  quantity: number | null;
  unitName: string | null;
  unitPlural: string | null;
  note: string | null;
  source: "manual" | "low_stock" | "expiring" | "recipe";
  checked: boolean;
  checkedByName: string | null;
  pickedQuantity: number;
  department: string;
  emoji: string | null;
}

const DEPARTMENT_ORDER = ["ירקות ופירות", "לחם ומאפים", "מוצרי חלב וביצים", "בשר ודגים", "קפואים", "יבשים", "שימורים", "תבלינים", "חטיפים", "משקאות", "ניקיון", "כללי"];

export async function listItems(householdId: string, listId: string): Promise<ShoppingItemView[]> {
  await requireList(householdId, listId);
  const rows = await getDb()
    .select({
      i: shoppingItems,
      unitName: units.name,
      unitPlural: units.pluralName,
      department: categories.storeDepartment,
      categoryName: categories.name,
      emoji: products.emoji,
      checkedByName: user.name,
    })
    .from(shoppingItems)
    .leftJoin(products, eq(products.id, shoppingItems.productId))
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(units, eq(units.id, shoppingItems.unitId))
    .leftJoin(user, eq(user.id, shoppingItems.checkedBy))
    .where(eq(shoppingItems.listId, listId))
    .orderBy(asc(shoppingItems.createdAt));
  return rows.map(({ i, unitName, unitPlural, department, categoryName, emoji, checkedByName }) => ({
    id: i.id,
    listId: i.listId,
    productId: i.productId,
    name: i.name,
    quantity: i.quantity,
    unitName,
    unitPlural,
    note: i.note,
    source: i.source,
    checked: Boolean(i.checkedAt),
    checkedByName: i.checkedAt ? checkedByName : null,
    pickedQuantity: i.pickedQuantity,
    department: department ?? categoryName ?? "כללי",
    emoji,
  }));
}

export function groupByDepartment(items: ShoppingItemView[]): { department: string; items: ShoppingItemView[] }[] {
  const map = new Map<string, ShoppingItemView[]>();
  for (const i of items) map.set(i.department, [...(map.get(i.department) ?? []), i]);
  const rank = (d: string) => {
    const idx = DEPARTMENT_ORDER.indexOf(d);
    return idx === -1 ? DEPARTMENT_ORDER.length : idx;
  };
  return [...map.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "he"))
    .map(([department, list]) => ({ department, items: list }));
}

async function findProductByName(householdId: string, name: string) {
  const all = await getDb().select().from(products).where(eq(products.householdId, householdId));
  const n = name.trim();
  return all.find((p) => p.name === n) ?? all.find((p) => p.name.includes(n) || n.includes(p.name)) ?? null;
}

export interface AddItemInput {
  name: string;
  quantity?: number | null;
  note?: string | null;
  productId?: string | null;
  source?: "manual" | "low_stock" | "expiring" | "recipe";
}

export async function addItem(householdId: string, listId: string, input: AddItemInput) {
  await requireList(householdId, listId);
  let name = input.name.trim();
  let quantity = input.quantity ?? null;
  // Single-item entry goes through the same parser, so "-3 עגבניות" becomes 3 x עגבניות.
  if (!input.productId && name) {
    const parsed = parseShoppingLine(name);
    if (parsed) {
      name = parsed.name;
      if (parsed.quantity !== null && (quantity === null || quantity === undefined)) quantity = parsed.quantity;
    } else name = "";
  }
  if (!name) throw new ShoppingError("חסר שם פריט");
  const db = getDb();
  let product = null as typeof products.$inferSelect | null;
  if (input.productId) {
    const [p] = await db.select().from(products).where(and(eq(products.id, input.productId), eq(products.householdId, householdId))).limit(1);
    product = p ?? null;
  } else {
    product = await findProductByName(householdId, name);
  }
  // Merge with an existing open item for the same product/name.
  const open = await db.select().from(shoppingItems).where(and(eq(shoppingItems.listId, listId), isNull(shoppingItems.checkedAt)));
  const dup = open.find((i) => (product && i.productId === product.id) || i.name === (product?.name ?? name));
  if (dup) {
    if (quantity) await db.update(shoppingItems).set({ quantity: (dup.quantity ?? 0) + quantity }).where(eq(shoppingItems.id, dup.id));
    return dup;
  }
  const [row] = await db
    .insert(shoppingItems)
    .values({
      listId,
      productId: product?.id ?? null,
      name: product?.name ?? name,
      quantity,
      unitId: product?.unitId ?? null,
      note: input.note?.trim() || null,
      source: input.source ?? "manual",
    })
    .returning();
  return row;
}

/**
 * Parses pasted or dictated text: lines, commas, "2 חלב", "חלב x2", "חלב 2".
 * List markers ("-", "*", "•", "1.", "1)") are removed even when glued to the
 * quantity ("-3 עגבניות" -> 3 x עגבניות), so a marker never becomes part of a name.
 */
export function parseShoppingText(text: string, opts: { splitConjunctions?: boolean } = {}): { name: string; quantity: number | null }[] {
  return text
    .split(opts.splitConjunctions === false ? /[\n,;]+/ : /[\n,;]+|\s+ו-?(?=\S)/)
    .map((part) => stripListMarker(part))
    .filter(Boolean)
    .map((part) => {
      let m = /^(\d+(?:[.,]\d+)?)\s*(?:x|×)?\s+(.+)$/.exec(part);
      if (m) return { name: cleanItemName(m[2]), quantity: Number(m[1].replace(",", ".")) };
      m = /^(.+?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)$/i.exec(part);
      if (m) return { name: cleanItemName(m[1]), quantity: Number(m[2].replace(",", ".")) };
      m = /^(.+?)\s+(\d+(?:[.,]\d+)?)$/.exec(part);
      if (m) return { name: cleanItemName(m[1]), quantity: Number(m[2].replace(",", ".")) };
      return { name: cleanItemName(part), quantity: null };
    })
    .filter((i) => i.name.length > 0 && /[\p{L}\p{N}]/u.test(i.name));
}

function stripListMarker(part: string): string {
  return part
    .replace(/^\s*(?:[-–—*•·]+\s*|(?<!\d)\d{1,2}[.)]\s+)+/, "")
    .replace(/\s*[-–—*•·]+\s*$/, "")
    .trim();
}

function cleanItemName(name: string): string {
  return stripListMarker(name).replace(/\s+/g, " ").trim();
}

/** Parses one line (no splitting) into a name and an optional quantity. Returns null when nothing is left. */
export function parseShoppingLine(line: string): { name: string; quantity: number | null } | null {
  return parseShoppingText(line, { splitConjunctions: false }).at(0) ?? null;
}

export async function addManyFromText(householdId: string, listId: string, text: string) {
  const parsed = parseShoppingText(text);
  for (const p of parsed) await addItem(householdId, listId, p);
  return parsed.length;
}

export async function updateItem(householdId: string, itemId: string, input: { quantity?: number | null; note?: string | null; name?: string }) {
  await requireItem(householdId, itemId);
  const set: Partial<typeof shoppingItems.$inferInsert> = {};
  if (input.quantity !== undefined) set.quantity = input.quantity;
  if (input.note !== undefined) set.note = input.note?.trim() || null;
  if (input.name !== undefined && input.name.trim()) set.name = input.name.trim();
  if (Object.keys(set).length) await getDb().update(shoppingItems).set(set).where(eq(shoppingItems.id, itemId));
}

export async function deleteItem(householdId: string, itemId: string) {
  await requireItem(householdId, itemId);
  await getDb().delete(shoppingItems).where(eq(shoppingItems.id, itemId));
}

export async function setChecked(householdId: string, itemId: string, checked: boolean, userId: string | null) {
  const item = await requireItem(householdId, itemId);
  await getDb()
    .update(shoppingItems)
    .set(checked ? { checkedAt: new Date(), checkedBy: userId, pickedQuantity: item.quantity ?? 1 } : { checkedAt: null, checkedBy: null, pickedQuantity: 0 })
    .where(eq(shoppingItems.id, itemId));
}

/** Partial collection: sets how many were picked; marks the item collected when the full quantity is reached. */
export async function setPicked(householdId: string, itemId: string, picked: number, userId: string | null) {
  const item = await requireItem(householdId, itemId);
  const target = item.quantity ?? 1;
  const p = Math.max(0, Math.min(picked, target));
  const full = p >= target - EPS;
  await getDb()
    .update(shoppingItems)
    .set({ pickedQuantity: p, checkedAt: full ? new Date() : null, checkedBy: full ? userId : null })
    .where(eq(shoppingItems.id, itemId));
}

export async function clearChecked(householdId: string, listId: string) {
  await requireList(householdId, listId);
  await getDb().delete(shoppingItems).where(and(eq(shoppingItems.listId, listId), sql`${shoppingItems.checkedAt} is not null`));
}

/** Auto-fill (SHL-117): products below minimum and products expiring soon. Recipe gaps come with the recipes milestone. */
export async function autoFill(householdId: string, listId: string, opts: { alertDays?: number } = {}) {
  await requireList(householdId, listId);
  const inventory = await getInventory(householdId, { alertDays: opts.alertDays ?? 7 });
  let low = 0;
  let expiring = 0;
  for (const item of inventory) {
    if (item.lowStock) {
      const missing = Math.max(1, Math.ceil((item.minQuantity ?? 0) - item.quantity));
      await addItem(householdId, listId, { name: item.name, productId: item.id, quantity: missing, source: "low_stock" });
      low++;
    } else if (item.quantity > 0 && (item.expiringSoon || item.expired)) {
      await addItem(householdId, listId, { name: item.name, productId: item.id, quantity: 1, source: "expiring" });
      expiring++;
    }
  }
  return { low, expiring, total: low + expiring };
}

/** Adds a catalog product to the list (from the product page). */
export async function addProductToList(householdId: string, productId: string, listId?: string | null) {
  const lists = await listLists(householdId);
  const list = (listId && lists.find((l) => l.id === listId)) || lists.find((l) => l.isDefault) || lists[0];
  const [p] = await getDb().select().from(products).where(and(eq(products.id, productId), eq(products.householdId, householdId))).limit(1);
  if (!p) throw new ShoppingError("המוצר לא נמצא");
  await addItem(householdId, list.id, { name: p.name, productId: p.id, quantity: 1 });
  return list;
}

/** Finishes shopping (SHL-119): collected items move into stock (default location, category shelf life), then leave the list. */
export async function finishShopping(householdId: string, listId: string, userId: string | null) {
  await requireList(householdId, listId);
  const items = await listItems(householdId, listId);
  const collected = items.filter((i) => i.checked || i.pickedQuantity > 0);
  let moved = 0;
  for (const i of collected) {
    const quantity = i.checked ? i.quantity ?? 1 : i.pickedQuantity;
    if (i.productId && quantity > 0) {
      await purchaseStock(householdId, { productId: i.productId, quantity, userId, note: "מרשימת הקניות" });
      moved++;
    }
    if (i.checked) await getDb().delete(shoppingItems).where(eq(shoppingItems.id, i.id));
    else await getDb().update(shoppingItems).set({ quantity: Math.max(0, (i.quantity ?? 1) - i.pickedQuantity), pickedQuantity: 0 }).where(eq(shoppingItems.id, i.id));
  }
  return { collected: collected.length, moved };
}

export async function estimateCost(householdId: string, items: ShoppingItemView[]) {
  const ids = items.map((i) => i.productId).filter((x): x is string => Boolean(x));
  if (!ids.length) return { total: 0, storeName: null as string | null };
  const prices = await getPriceSummaries(householdId, ids);
  let total = 0;
  const storeCount = new Map<string, number>();
  for (const i of items) {
    if (i.checked || !i.productId) continue;
    const p = prices.get(i.productId);
    if (p?.lastPrice) total += p.lastPrice * (i.quantity ?? 1);
    if (p?.lastStoreName) storeCount.set(p.lastStoreName, (storeCount.get(p.lastStoreName) ?? 0) + 1);
  }
  const storeName = [...storeCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { total, storeName };
}

export { stores };
