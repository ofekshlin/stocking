// Catalog services (milestone 4, SHL-95..SHL-100): locations, categories, units
// and conversions, parent products, products, stores and prices, quick add.
// Every function takes the active household id and only touches rows of that household.
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  barcodes,
  categories,
  locations,
  parentProducts,
  productPrices,
  products,
  stockBatches,
  stores,
  unitConversions,
  units,
} from "@/db/schema";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_CONVERSIONS,
  DEFAULT_LOCATIONS,
  DEFAULT_STORES,
  DEFAULT_UNITS,
  QUICK_ADD_GROUPS,
} from "./catalog-defaults";

export class CatalogError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "invalid" | "duplicate" | "in_use" = "invalid",
  ) {
    super(message);
  }
}

function cleanName(value: string | null | undefined, max = 80): string {
  const v = (value ?? "").trim().replace(/\s+/g, " ");
  if (!v) throw new CatalogError("שם חסר", "invalid");
  if (v.length > max) throw new CatalogError("השם ארוך מדי", "invalid");
  return v;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message + String((err as { cause?: unknown }).cause ?? ""));
}

// ---------- Defaults ----------

/** Seeds default locations, categories, units, conversions and stores once per household. */
export async function ensureHouseholdDefaults(householdId: string): Promise<void> {
  const db = getDb();
  const existing = await db.select({ id: locations.id }).from(locations).where(eq(locations.householdId, householdId)).limit(1);
  const existingUnits = await db.select({ id: units.id }).from(units).where(eq(units.householdId, householdId)).limit(1);
  if (existing.length && existingUnits.length) return;

  if (!existing.length) {
    await db
      .insert(locations)
      .values(DEFAULT_LOCATIONS.map((l, i) => ({ householdId, name: l.name, emoji: l.emoji, isFreezer: Boolean(l.isFreezer), sortOrder: i })))
      .onConflictDoNothing();
  }
  const existingCats = await db.select({ id: categories.id }).from(categories).where(eq(categories.householdId, householdId)).limit(1);
  if (!existingCats.length) {
    await db
      .insert(categories)
      .values(DEFAULT_CATEGORIES.map((c, i) => ({ householdId, name: c.name, storeDepartment: c.storeDepartment, defaultShelfLifeDays: c.defaultShelfLifeDays, sortOrder: i })))
      .onConflictDoNothing();
  }
  if (!existingUnits.length) {
    await db
      .insert(units)
      .values(DEFAULT_UNITS.map((u) => ({ householdId, name: u.name, pluralName: u.pluralName ?? null })))
      .onConflictDoNothing();
    const all = await db.select().from(units).where(eq(units.householdId, householdId));
    const byName = new Map(all.map((u) => [u.name, u.id]));
    const conv = DEFAULT_CONVERSIONS.flatMap((c) => {
      const from = byName.get(c.from);
      const to = byName.get(c.to);
      return from && to ? [{ householdId, fromUnitId: from, toUnitId: to, factor: c.factor }] : [];
    });
    if (conv.length) await db.insert(unitConversions).values(conv);
  }
  const existingStores = await db.select({ id: stores.id }).from(stores).where(eq(stores.householdId, householdId)).limit(1);
  if (!existingStores.length) {
    await db.insert(stores).values(DEFAULT_STORES.map((name) => ({ householdId, name }))).onConflictDoNothing();
  }
}

// ---------- Locations (SHL-95) ----------

export async function listLocations(householdId: string) {
  return getDb().select().from(locations).where(eq(locations.householdId, householdId)).orderBy(asc(locations.sortOrder), asc(locations.name));
}

export async function createLocation(householdId: string, input: { name: string; emoji?: string | null; isFreezer?: boolean }) {
  const db = getDb();
  const name = cleanName(input.name, 40);
  const [last] = await db
    .select({ max: sql<number>`coalesce(max(${locations.sortOrder}), -1)` })
    .from(locations)
    .where(eq(locations.householdId, householdId));
  try {
    const [row] = await db
      .insert(locations)
      .values({ householdId, name, emoji: input.emoji?.trim() || "📍", isFreezer: Boolean(input.isFreezer), sortOrder: (last?.max ?? -1) + 1 })
      .returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיים מיקום בשם הזה", "duplicate");
    throw err;
  }
}

export async function updateLocation(householdId: string, id: string, input: { name: string; emoji?: string | null; isFreezer?: boolean }) {
  const db = getDb();
  try {
    const rows = await db
      .update(locations)
      .set({ name: cleanName(input.name, 40), emoji: input.emoji?.trim() || "📍", isFreezer: Boolean(input.isFreezer) })
      .where(and(eq(locations.id, id), eq(locations.householdId, householdId)))
      .returning();
    if (!rows.length) throw new CatalogError("המיקום לא נמצא", "not_found");
    return rows[0];
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיים מיקום בשם הזה", "duplicate");
    throw err;
  }
}

export async function moveLocation(householdId: string, id: string, direction: "up" | "down") {
  const list = await listLocations(householdId);
  const idx = list.findIndex((l) => l.id === id);
  const swap = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swap < 0 || swap >= list.length) return;
  const db = getDb();
  const order = list.map((l) => l.id);
  [order[idx], order[swap]] = [order[swap], order[idx]];
  for (let i = 0; i < order.length; i++) {
    await db.update(locations).set({ sortOrder: i }).where(and(eq(locations.id, order[i]), eq(locations.householdId, householdId)));
  }
}

export async function deleteLocation(householdId: string, id: string) {
  const db = getDb();
  const [stock] = await db
    .select({ n: sql<number>`count(*)` })
    .from(stockBatches)
    .where(and(eq(stockBatches.householdId, householdId), eq(stockBatches.locationId, id), sql`${stockBatches.quantity} > 0`));
  if ((stock?.n ?? 0) > 0) throw new CatalogError("יש במלאי מוצרים במיקום הזה. העבירו אותם קודם למיקום אחר.", "in_use");
  const rows = await db.delete(locations).where(and(eq(locations.id, id), eq(locations.householdId, householdId))).returning();
  if (!rows.length) throw new CatalogError("המיקום לא נמצא", "not_found");
}

// ---------- Categories ----------

export async function listCategories(householdId: string) {
  return getDb().select().from(categories).where(eq(categories.householdId, householdId)).orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function createCategory(householdId: string, input: { name: string; storeDepartment?: string | null; defaultShelfLifeDays?: number | null }) {
  const db = getDb();
  try {
    const [row] = await db
      .insert(categories)
      .values({
        householdId,
        name: cleanName(input.name, 40),
        storeDepartment: input.storeDepartment?.trim() || null,
        defaultShelfLifeDays: input.defaultShelfLifeDays ?? null,
      })
      .returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיימת קטגוריה בשם הזה", "duplicate");
    throw err;
  }
}

export async function deleteCategory(householdId: string, id: string) {
  await getDb().delete(categories).where(and(eq(categories.id, id), eq(categories.householdId, householdId)));
}

// ---------- Units and conversions (SHL-97) ----------

export async function listUnits(householdId: string) {
  return getDb().select().from(units).where(eq(units.householdId, householdId)).orderBy(asc(units.name));
}

export async function createUnit(householdId: string, input: { name: string; pluralName?: string | null }) {
  try {
    const [row] = await getDb()
      .insert(units)
      .values({ householdId, name: cleanName(input.name, 20), pluralName: input.pluralName?.trim() || null })
      .returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיימת יחידה בשם הזה", "duplicate");
    throw err;
  }
}

export async function deleteUnit(householdId: string, id: string) {
  await getDb().delete(units).where(and(eq(units.id, id), eq(units.householdId, householdId)));
}

export async function listConversions(householdId: string) {
  return getDb().select().from(unitConversions).where(eq(unitConversions.householdId, householdId));
}

export async function createConversion(
  householdId: string,
  input: { fromUnitId: string; toUnitId: string; factor: number; productId?: string | null },
) {
  if (!input.fromUnitId || !input.toUnitId || input.fromUnitId === input.toUnitId) throw new CatalogError("בחרו שתי יחידות שונות", "invalid");
  if (!(input.factor > 0) || !Number.isFinite(input.factor)) throw new CatalogError("מקדם ההמרה חייב להיות מספר חיובי", "invalid");
  const db = getDb();
  const owned = await db
    .select({ id: units.id })
    .from(units)
    .where(and(eq(units.householdId, householdId), inArray(units.id, [input.fromUnitId, input.toUnitId])));
  if (owned.length !== 2) throw new CatalogError("היחידה לא נמצאה", "not_found");
  if (input.productId) await requireProduct(householdId, input.productId);
  const [row] = await db
    .insert(unitConversions)
    .values({ householdId, fromUnitId: input.fromUnitId, toUnitId: input.toUnitId, factor: input.factor, productId: input.productId ?? null })
    .returning();
  return row;
}

export async function deleteConversion(householdId: string, id: string) {
  await getDb().delete(unitConversions).where(and(eq(unitConversions.id, id), eq(unitConversions.householdId, householdId)));
}

/**
 * Converts a quantity between units. Product-specific conversions win over generic ones,
 * and the reverse direction is derived automatically. Returns null when no conversion exists.
 */
export function convertQuantity(
  conversions: { fromUnitId: string; toUnitId: string; factor: number; productId: string | null }[],
  quantity: number,
  fromUnitId: string,
  toUnitId: string,
  productId?: string | null,
): number | null {
  if (fromUnitId === toUnitId) return quantity;
  const candidates = conversions.filter((c) => !c.productId || c.productId === productId);
  const ordered = [...candidates.filter((c) => c.productId), ...candidates.filter((c) => !c.productId)];
  for (const c of ordered) {
    if (c.fromUnitId === fromUnitId && c.toUnitId === toUnitId) return quantity * c.factor;
    if (c.fromUnitId === toUnitId && c.toUnitId === fromUnitId && c.factor !== 0) return quantity / c.factor;
  }
  return null;
}

// ---------- Parent products (SHL-98) ----------

export async function listParentProducts(householdId: string) {
  return getDb().select().from(parentProducts).where(eq(parentProducts.householdId, householdId)).orderBy(asc(parentProducts.name));
}

export async function createParentProduct(householdId: string, name: string) {
  try {
    const [row] = await getDb().insert(parentProducts).values({ householdId, name: cleanName(name, 60) }).returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיים מוצר אב בשם הזה", "duplicate");
    throw err;
  }
}

export async function deleteParentProduct(householdId: string, id: string) {
  await getDb().delete(parentProducts).where(and(eq(parentProducts.id, id), eq(parentProducts.householdId, householdId)));
}

// ---------- Stores and prices (SHL-99) ----------

export async function listStores(householdId: string) {
  return getDb().select().from(stores).where(eq(stores.householdId, householdId)).orderBy(asc(stores.name));
}

export async function createStore(householdId: string, name: string) {
  try {
    const [row] = await getDb().insert(stores).values({ householdId, name: cleanName(name, 40) }).returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new CatalogError("כבר קיימת חנות בשם הזה", "duplicate");
    throw err;
  }
}

export async function deleteStore(householdId: string, id: string) {
  await getDb().delete(stores).where(and(eq(stores.id, id), eq(stores.householdId, householdId)));
}

export async function recordPrice(
  householdId: string,
  input: { productId: string; storeId?: string | null; price: number; quantity?: number; purchasedAt?: Date },
) {
  await requireProduct(householdId, input.productId);
  if (!(input.price >= 0) || !Number.isFinite(input.price)) throw new CatalogError("מחיר לא תקין", "invalid");
  if (input.storeId) {
    const [s] = await getDb().select({ id: stores.id }).from(stores).where(and(eq(stores.id, input.storeId), eq(stores.householdId, householdId))).limit(1);
    if (!s) throw new CatalogError("החנות לא נמצאה", "not_found");
  }
  const [row] = await getDb()
    .insert(productPrices)
    .values({
      productId: input.productId,
      storeId: input.storeId ?? null,
      price: input.price,
      quantity: input.quantity && input.quantity > 0 ? input.quantity : 1,
      purchasedAt: input.purchasedAt ?? new Date(),
    })
    .returning();
  return row;
}

export interface PriceSummary {
  lastPrice: number | null;
  lastStoreId: string | null;
  lastStoreName: string | null;
  lastPurchasedAt: Date | null;
  averagePrice: number | null;
  count: number;
}

/** Last and average unit price per product (price is stored per purchase; unit price = price / quantity). */
export async function getPriceSummaries(householdId: string, productIds?: string[]): Promise<Map<string, PriceSummary>> {
  const db = getDb();
  const rows = await db
    .select({
      productId: productPrices.productId,
      storeId: productPrices.storeId,
      storeName: stores.name,
      price: productPrices.price,
      quantity: productPrices.quantity,
      purchasedAt: productPrices.purchasedAt,
    })
    .from(productPrices)
    .innerJoin(products, eq(products.id, productPrices.productId))
    .leftJoin(stores, eq(stores.id, productPrices.storeId))
    .where(and(eq(products.householdId, householdId), productIds?.length ? inArray(productPrices.productId, productIds) : undefined))
    .orderBy(asc(productPrices.purchasedAt));
  const map = new Map<string, PriceSummary & { sum: number }>();
  for (const r of rows) {
    const unitPrice = r.price / (r.quantity || 1);
    const cur = map.get(r.productId) ?? {
      lastPrice: null,
      lastStoreId: null,
      lastStoreName: null,
      lastPurchasedAt: null,
      averagePrice: null,
      count: 0,
      sum: 0,
    };
    cur.sum += unitPrice;
    cur.count += 1;
    cur.lastPrice = unitPrice;
    cur.lastStoreId = r.storeId;
    cur.lastStoreName = r.storeName;
    cur.lastPurchasedAt = r.purchasedAt;
    cur.averagePrice = cur.sum / cur.count;
    map.set(r.productId, cur);
  }
  return map;
}

export async function listProductPrices(householdId: string, productId: string) {
  await requireProduct(householdId, productId);
  return getDb()
    .select({ id: productPrices.id, price: productPrices.price, quantity: productPrices.quantity, purchasedAt: productPrices.purchasedAt, storeName: stores.name })
    .from(productPrices)
    .leftJoin(stores, eq(stores.id, productPrices.storeId))
    .where(eq(productPrices.productId, productId))
    .orderBy(sql`${productPrices.purchasedAt} desc`);
}

// ---------- Products (SHL-96) ----------

export interface ProductInput {
  name: string;
  emoji?: string | null;
  imageUrl?: string | null;
  categoryId?: string | null;
  defaultLocationId?: string | null;
  unitId?: string | null;
  parentProductId?: string | null;
  minQuantity?: number | null;
  defaultShelfLifeDays?: number | null;
  daysAfterOpening?: number | null;
  openLocationId?: string | null;
  expiryKind?: "best_before" | "expires";
  defaultStoreId?: string | null;
  doNotFreeze?: boolean;
  daysAfterFreezing?: number | null;
  daysAfterThawing?: number | null;
  notes?: string | null;
  barcode?: string | null;
}

const MAX_IMAGE_CHARS = 400_000; // ~300 KB data URL

function validateImage(url: string | null | undefined): string | null {
  const v = url?.trim();
  if (!v) return null;
  if (v.startsWith("data:image/")) {
    if (v.length > MAX_IMAGE_CHARS) throw new CatalogError("התמונה גדולה מדי", "invalid");
    return v;
  }
  if (/^https:\/\//i.test(v)) return v.slice(0, 2000);
  throw new CatalogError("כתובת תמונה לא תקינה", "invalid");
}

function optInt(n: number | null | undefined): number | null {
  if (n === null || n === undefined || Number.isNaN(n)) return null;
  if (n < 0) throw new CatalogError("מספר לא תקין", "invalid");
  return Math.round(n);
}

async function assertOwned(householdId: string, input: ProductInput) {
  const db = getDb();
  const checks: [string | null | undefined, Promise<{ id: string }[]>][] = [
    [input.categoryId, input.categoryId ? db.select({ id: categories.id }).from(categories).where(and(eq(categories.id, input.categoryId), eq(categories.householdId, householdId))) : Promise.resolve([])],
    [input.defaultLocationId, input.defaultLocationId ? db.select({ id: locations.id }).from(locations).where(and(eq(locations.id, input.defaultLocationId), eq(locations.householdId, householdId))) : Promise.resolve([])],
    [input.openLocationId, input.openLocationId ? db.select({ id: locations.id }).from(locations).where(and(eq(locations.id, input.openLocationId), eq(locations.householdId, householdId))) : Promise.resolve([])],
    [input.unitId, input.unitId ? db.select({ id: units.id }).from(units).where(and(eq(units.id, input.unitId), eq(units.householdId, householdId))) : Promise.resolve([])],
    [input.parentProductId, input.parentProductId ? db.select({ id: parentProducts.id }).from(parentProducts).where(and(eq(parentProducts.id, input.parentProductId), eq(parentProducts.householdId, householdId))) : Promise.resolve([])],
    [input.defaultStoreId, input.defaultStoreId ? db.select({ id: stores.id }).from(stores).where(and(eq(stores.id, input.defaultStoreId), eq(stores.householdId, householdId))) : Promise.resolve([])],
  ];
  for (const [value, p] of checks) {
    if (value && !(await p).length) throw new CatalogError("אחד הערכים שנבחרו לא שייך לבית הזה", "not_found");
  }
}

function productValues(input: ProductInput) {
  return {
    name: cleanName(input.name, 100),
    emoji: input.emoji?.trim() || null,
    imageUrl: validateImage(input.imageUrl),
    categoryId: input.categoryId || null,
    defaultLocationId: input.defaultLocationId || null,
    unitId: input.unitId || null,
    parentProductId: input.parentProductId || null,
    minQuantity: input.minQuantity === null || input.minQuantity === undefined || Number.isNaN(input.minQuantity) ? null : Math.max(0, input.minQuantity),
    defaultShelfLifeDays: optInt(input.defaultShelfLifeDays),
    daysAfterOpening: optInt(input.daysAfterOpening),
    openLocationId: input.openLocationId || null,
    expiryKind: input.expiryKind ?? "best_before",
    defaultStoreId: input.defaultStoreId || null,
    doNotFreeze: Boolean(input.doNotFreeze),
    daysAfterFreezing: optInt(input.daysAfterFreezing),
    daysAfterThawing: optInt(input.daysAfterThawing),
    notes: input.notes?.trim() || null,
  };
}

async function setBarcode(householdId: string, productId: string, code: string | null | undefined) {
  if (code === undefined) return;
  const db = getDb();
  const c = code?.trim() ?? "";
  await db.delete(barcodes).where(and(eq(barcodes.productId, productId), eq(barcodes.householdId, householdId)));
  if (c) {
    if (!/^[0-9A-Za-z-]{4,32}$/.test(c)) throw new CatalogError("ברקוד לא תקין", "invalid");
    await db.insert(barcodes).values({ householdId, productId, code: c, source: "manual" });
  }
}

export async function createProduct(householdId: string, input: ProductInput) {
  await assertOwned(householdId, input);
  const [row] = await getDb().insert(products).values({ householdId, ...productValues(input) }).returning();
  await setBarcode(householdId, row.id, input.barcode);
  return row;
}

export async function updateProduct(householdId: string, id: string, input: ProductInput) {
  await requireProduct(householdId, id);
  await assertOwned(householdId, input);
  const [row] = await getDb()
    .update(products)
    .set(productValues(input))
    .where(and(eq(products.id, id), eq(products.householdId, householdId)))
    .returning();
  await setBarcode(householdId, id, input.barcode);
  return row;
}

export async function deleteProduct(householdId: string, id: string) {
  const rows = await getDb().delete(products).where(and(eq(products.id, id), eq(products.householdId, householdId))).returning();
  if (!rows.length) throw new CatalogError("המוצר לא נמצא", "not_found");
}

export async function requireProduct(householdId: string, id: string) {
  const [row] = await getDb().select().from(products).where(and(eq(products.id, id), eq(products.householdId, householdId))).limit(1);
  if (!row) throw new CatalogError("המוצר לא נמצא", "not_found");
  return row;
}

export async function getProduct(householdId: string, id: string) {
  const db = getDb();
  const [row] = await db
    .select({
      product: products,
      categoryName: categories.name,
      categoryShelfLife: categories.defaultShelfLifeDays,
      locationName: locations.name,
      locationEmoji: locations.emoji,
      unitName: units.name,
      unitPlural: units.pluralName,
      parentName: parentProducts.name,
      storeName: stores.name,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(locations, eq(locations.id, products.defaultLocationId))
    .leftJoin(units, eq(units.id, products.unitId))
    .leftJoin(parentProducts, eq(parentProducts.id, products.parentProductId))
    .leftJoin(stores, eq(stores.id, products.defaultStoreId))
    .where(and(eq(products.id, id), eq(products.householdId, householdId)))
    .limit(1);
  if (!row) return null;
  const codes = await db
    .select({ code: barcodes.code })
    .from(barcodes)
    .where(and(eq(barcodes.productId, id), or(eq(barcodes.householdId, householdId), isNull(barcodes.householdId))));
  return { ...row, barcode: codes[0]?.code ?? null };
}

export async function listProducts(householdId: string) {
  return getDb()
    .select({
      product: products,
      categoryName: categories.name,
      locationName: locations.name,
      unitName: units.name,
      unitPlural: units.pluralName,
      parentName: parentProducts.name,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(locations, eq(locations.id, products.defaultLocationId))
    .leftJoin(units, eq(units.id, products.unitId))
    .leftJoin(parentProducts, eq(parentProducts.id, products.parentProductId))
    .where(eq(products.householdId, householdId))
    .orderBy(asc(products.name));
}

// ---------- Quick add (SHL-100) ----------

/** Adds selected quick-add items to the catalog (skipping names that already exist). Returns the created count. */
export async function quickAddProducts(householdId: string, names: string[]): Promise<number> {
  await ensureHouseholdDefaults(householdId);
  const wanted = new Set(names);
  const items = QUICK_ADD_GROUPS.flatMap((g) => g.items).filter((i) => wanted.has(i.name));
  if (!items.length) return 0;
  const [locs, cats, uns, existing] = await Promise.all([
    listLocations(householdId),
    listCategories(householdId),
    listUnits(householdId),
    getDb().select({ name: products.name }).from(products).where(eq(products.householdId, householdId)),
  ]);
  const have = new Set(existing.map((p) => p.name));
  const values = items
    .filter((i) => !have.has(i.name))
    .map((i) => ({
      householdId,
      name: i.name,
      emoji: i.emoji,
      categoryId: cats.find((c) => c.name === i.category)?.id ?? null,
      defaultLocationId: locs.find((l) => l.name === i.location)?.id ?? null,
      unitId: uns.find((u) => u.name === i.unit)?.id ?? null,
      defaultShelfLifeDays: i.shelfLifeDays ?? null,
    }));
  if (!values.length) return 0;
  await getDb().insert(products).values(values);
  return values.length;
}
