// Backup and export of household data (SHL-139).
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";

export const BACKUP_FORMAT = "stocking-household-backup";
export const BACKUP_VERSION = 1;

async function byHousehold<T extends { householdId: unknown }>(table: T, householdId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = table as any;
  return getDb().select().from(t).where(eq(t.householdId, householdId));
}

/** Full JSON backup of one household's shared data (no login credentials or sessions). */
export async function exportHouseholdBackup(householdId: string) {
  const db = getDb();
  const [household] = await db.select({ id: s.households.id, name: s.households.name, createdAt: s.households.createdAt }).from(s.households).where(eq(s.households.id, householdId)).limit(1);
  const members = await db
    .select({ userId: s.householdMembers.userId, role: s.householdMembers.role, nickname: s.householdMembers.nickname, name: s.user.name, joinedAt: s.householdMembers.joinedAt })
    .from(s.householdMembers)
    .leftJoin(s.user, eq(s.user.id, s.householdMembers.userId))
    .where(eq(s.householdMembers.householdId, householdId));
  const lists = await byHousehold(s.shoppingLists, householdId);
  const listIds = (lists as { id: string }[]).map((l) => l.id);
  const cLists = await byHousehold(s.customLists, householdId);
  const cListIds = (cLists as { id: string }[]).map((l) => l.id);
  const fields = await byHousehold(s.customFields, householdId);
  const fieldIds = (fields as { id: string }[]).map((f) => f.id);
  const prods = await byHousehold(s.products, householdId);
  const prodIds = (prods as { id: string }[]).map((p) => p.id);
  const recs = await byHousehold(s.recipes, householdId);
  const recIds = (recs as { id: string }[]).map((r) => r.id);
  const rcpts = await byHousehold(s.receipts, householdId);
  const rcptIds = (rcpts as { id: string }[]).map((r) => r.id);
  const equip = await byHousehold(s.equipment, householdId);
  const equipIds = (equip as { id: string }[]).map((e) => e.id);

  const data = {
    locations: await byHousehold(s.locations, householdId),
    categories: await byHousehold(s.categories, householdId),
    units: await byHousehold(s.units, householdId),
    unitConversions: await byHousehold(s.unitConversions, householdId),
    parentProducts: await byHousehold(s.parentProducts, householdId),
    stores: await byHousehold(s.stores, householdId),
    products: prods,
    barcodes: await byHousehold(s.barcodes, householdId),
    productPrices: prodIds.length ? await db.select().from(s.productPrices).where(inArray(s.productPrices.productId, prodIds)) : [],
    stockBatches: await byHousehold(s.stockBatches, householdId),
    stockMovements: await byHousehold(s.stockMovements, householdId),
    shoppingLists: lists,
    shoppingItems: listIds.length ? await db.select().from(s.shoppingItems).where(inArray(s.shoppingItems.listId, listIds)) : [],
    recipes: recs,
    recipeIngredients: recIds.length ? await db.select().from(s.recipeIngredients).where(inArray(s.recipeIngredients.recipeId, recIds)) : [],
    recipeDetails: recIds.length ? await db.select().from(s.recipeDetails).where(inArray(s.recipeDetails.recipeId, recIds)) : [],
    mealPlanEntries: await byHousehold(s.mealPlanEntries, householdId),
    foodPreferences: await db.select().from(s.householdFoodPreferences).where(eq(s.householdFoodPreferences.householdId, householdId)),
    chores: await byHousehold(s.chores, householdId),
    tasks: await byHousehold(s.tasks, householdId),
    equipment: equip,
    equipmentDetails: equipIds.length ? await db.select().from(s.equipmentDetails).where(inArray(s.equipmentDetails.equipmentId, equipIds)) : [],
    batteries: await byHousehold(s.batteries, householdId),
    calendarEvents: await byHousehold(s.calendarEvents, householdId),
    customLists: cLists,
    customListItems: cListIds.length ? await db.select().from(s.customListItems).where(inArray(s.customListItems.listId, cListIds)) : [],
    customFields: fields,
    customFieldValues: fieldIds.length ? await db.select().from(s.customFieldValues).where(inArray(s.customFieldValues.fieldId, fieldIds)) : [],
    receipts: (rcpts as Record<string, unknown>[]).map((r) => ({ ...r, rawText: undefined })),
    receiptItems: rcptIds.length ? await db.select().from(s.receiptItems).where(inArray(s.receiptItems.receiptId, rcptIds)) : [],
  };
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), household, members, data };
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const str = v instanceof Date ? v.toISOString() : String(v);
  return /[",\n\r]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
};

export function toCsv(headers: string[], rows: unknown[][]): string {
  // BOM so Excel opens Hebrew correctly.
  return "\uFEFF" + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function inventoryCsv(householdId: string) {
  const { getInventory } = await import("./stock");
  const inv = await getInventory(householdId);
  return toCsv(
    ["מוצר", "קטגוריה", "מיקומים", "כמות", "יחידה", "מינימום", "תפוגה קרובה"],
    inv.map((i) => [i.name, i.categoryName, i.locationNames.join(" / "), i.quantity, i.unitName, i.minQuantity, i.nextExpiry ? i.nextExpiry.toISOString().slice(0, 10) : ""]),
  );
}

export async function shoppingCsv(householdId: string) {
  const db = getDb();
  const lists = await db.select().from(s.shoppingLists).where(eq(s.shoppingLists.householdId, householdId));
  const items = lists.length ? await db.select().from(s.shoppingItems).where(inArray(s.shoppingItems.listId, lists.map((l) => l.id))) : [];
  const nameOf = new Map(lists.map((l) => [l.id, l.name]));
  return toCsv(
    ["רשימה", "פריט", "כמות", "הערה", "נקנה"],
    items.map((i) => [nameOf.get(i.listId), i.name, i.quantity, i.note, i.checkedAt ? "כן" : "לא"]),
  );
}

export async function movementsCsv(householdId: string) {
  const { listMovements, MOVEMENT_LABELS } = await import("./stock");
  const rows = await listMovements(householdId, { limit: 100000 });
  return toCsv(
    ["תאריך", "מוצר", "פעולה", "שינוי בכמות", "מי ביצע", "הערה", "בוטל"],
    rows.map((m) => [m.createdAt.toISOString(), m.productName, MOVEMENT_LABELS[m.type], m.quantityDelta, m.userName, m.note, m.undoneAt ? "כן" : "לא"]),
  );
}
