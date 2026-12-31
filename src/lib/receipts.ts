// Receipts (SHL-112..SHL-114): draft receipts awaiting review, item matching and
// confirmation into stock. Nothing enters stock before the user confirms the review screen.
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { barcodes, categories, locations, products, receiptItems, receipts, shoppingItems, shoppingLists, stores, unitConversions, units } from "@/db/schema";
import { convertQuantity, createProduct, ensureHouseholdDefaults } from "./catalog";
import { HINT_UNIT_DEFAULTS, defaultLineUnit, findUnitForHint, resolveStockQuantity, type UnitHint, type UnitLike } from "./receipt-units";
import { addDays, parseDateInput } from "./dates";
import { isHouseholdItemName, type ParsedReceipt } from "./receipt-parser";
import type { ExtractionMethod } from "./receipt-providers";
import { purchaseStock } from "./stock";

export class ReceiptError extends Error {}

export interface ReceiptItemReview {
  id: string;
  rawName: string;
  barcode: string | null;
  quantity: number;
  price: number | null;
  productId: string | null;
  kind: "food" | "household";
  included: boolean;
  bestBefore: string | null;
  locationId: string | null;
  unitId: string | null;
}

/**
 * Returns the household unit for a parser hint, reusing an existing unit with a matching
 * name (ק"ג / קילו / ק״ג, יחידה / יח') and creating the default unit only if none matches.
 */
async function ensureHintUnits(householdId: string): Promise<{ units: UnitLike[]; idFor: (hint: UnitHint) => string | null }> {
  const db = getDb();
  await ensureHouseholdDefaults(householdId);
  let list: UnitLike[] = await db.select({ id: units.id, name: units.name, pluralName: units.pluralName }).from(units).where(eq(units.householdId, householdId));
  const ids = new Map<UnitHint, string>();
  for (const hint of ["kg", "unit"] as UnitHint[]) {
    let found = findUnitForHint(list, hint);
    if (!found) {
      const def = HINT_UNIT_DEFAULTS[hint];
      await db.insert(units).values({ householdId, name: def.name, pluralName: def.pluralName }).onConflictDoNothing();
      list = await db.select({ id: units.id, name: units.name, pluralName: units.pluralName }).from(units).where(eq(units.householdId, householdId));
      found = findUnitForHint(list, hint);
    }
    if (found) ids.set(hint, found.id);
  }
  return { units: list, idFor: (hint) => ids.get(hint) ?? null };
}

function normalizeName(s: string): string {
  return s
    .replace(/["'״׳%]/g, "")
    .replace(/\d+(?:\.\d+)?\s*(?:גרם|גר|קג|ק"ג|ליטר|מל|מ"ל|יח|יחידות|גלילים)?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Finds the best catalog match: barcode first, then exact / contained names. */
export function matchProduct<T extends { id: string; name: string }>(
  name: string,
  catalog: T[],
  barcodeProductId?: string | null,
): T | null {
  if (barcodeProductId) {
    const byCode = catalog.find((p) => p.id === barcodeProductId);
    if (byCode) return byCode;
  }
  const n = normalizeName(name);
  if (!n) return null;
  const exact = catalog.find((p) => normalizeName(p.name) === n);
  if (exact) return exact;
  const contained = catalog
    .filter((p) => {
      const pn = normalizeName(p.name);
      return pn.length >= 2 && (n === pn || n.startsWith(pn + " ") || n.includes(" " + pn + " ") || n.endsWith(" " + pn) || pn.includes(n));
    })
    .sort((a, b) => normalizeName(b.name).length - normalizeName(a.name).length);
  return contained[0] ?? null;
}

async function barcodeProductMap(householdId: string, codes: string[]) {
  if (!codes.length) return new Map<string, string>();
  const rows = await getDb()
    .select({ code: barcodes.code, productId: barcodes.productId })
    .from(barcodes)
    .where(and(eq(barcodes.householdId, householdId), inArray(barcodes.code, codes)));
  return new Map(rows.filter((r) => r.productId).map((r) => [r.code, r.productId as string]));
}

export async function createReceiptDraft(
  householdId: string,
  userId: string | null,
  input: {
    source: "upload" | "link" | "text";
    fileName?: string | null;
    sourceUrl?: string | null;
    extraction: ExtractionMethod;
    parsed: ParsedReceipt;
    rawText?: string | null;
  },
) {
  const db = getDb();
  const catalog = await db.select({ id: products.id, name: products.name, defaultLocationId: products.defaultLocationId, categoryId: products.categoryId, shelf: products.defaultShelfLifeDays, unitId: products.unitId }).from(products).where(eq(products.householdId, householdId));
  const cats = await db.select().from(categories).where(eq(categories.householdId, householdId));
  const codeMap = await barcodeProductMap(householdId, input.parsed.items.map((i) => i.barcode).filter((c): c is string => Boolean(c)));
  const base = input.parsed.purchasedOn ? parseDateInput(input.parsed.purchasedOn) ?? new Date() : new Date();
  const hintUnits = input.parsed.items.length ? await ensureHintUnits(householdId) : null;

  const [receipt] = await db
    .insert(receipts)
    .values({
      householdId,
      source: input.source,
      fileName: input.fileName ?? null,
      sourceUrl: input.sourceUrl ?? null,
      storeName: input.parsed.storeName,
      purchasedOn: input.parsed.purchasedOn,
      total: input.parsed.total,
      extraction: input.extraction,
      rawText: input.rawText?.slice(0, 20000) ?? null,
      createdBy: userId,
    })
    .returning();

  if (input.parsed.items.length) {
    await db.insert(receiptItems).values(
      input.parsed.items.map((item, idx) => {
        const match = matchProduct(item.name, catalog, item.barcode ? codeMap.get(item.barcode) : null);
        const cat = match?.categoryId ? cats.find((c) => c.id === match.categoryId) : null;
        const shelf = match?.shelf ?? cat?.defaultShelfLifeDays ?? null;
        const household = !match && isHouseholdItemName(item.name);
        const hint: UnitHint = item.unitHint ?? "unit";
        const line = defaultLineUnit({
          hint,
          quantity: item.quantity,
          productUnitId: match?.unitId,
          hintUnitId: hintUnits!.idFor(hint),
          units: hintUnits!.units,
        });
        return {
          receiptId: receipt.id,
          position: idx,
          rawName: item.name.slice(0, 120),
          barcode: item.barcode,
          quantity: line.quantity,
          unitId: line.unitId,
          price: item.price,
          productId: match?.id ?? null,
          kind: household ? ("household" as const) : ("food" as const),
          included: true,
          bestBefore: shelf ? dayString(addDays(base, shelf)) : null,
          locationId: match?.defaultLocationId ?? null,
        };
      }),
    );
  }
  return receipt;
}

function dayString(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export async function getReceipt(householdId: string, receiptId: string) {
  const db = getDb();
  const [receipt] = await db.select().from(receipts).where(and(eq(receipts.id, receiptId), eq(receipts.householdId, householdId))).limit(1);
  if (!receipt) throw new ReceiptError("הקבלה לא נמצאה");
  const items = await db.select().from(receiptItems).where(eq(receiptItems.receiptId, receiptId)).orderBy(asc(receiptItems.position));
  return { receipt, items };
}

export async function listReceipts(householdId: string, limit = 20) {
  return getDb().select().from(receipts).where(eq(receipts.householdId, householdId)).orderBy(desc(receipts.createdAt)).limit(limit);
}

export async function updateReceiptHeader(householdId: string, receiptId: string, input: { storeName?: string | null; purchasedOn?: string | null }) {
  await getReceipt(householdId, receiptId);
  await getDb()
    .update(receipts)
    .set({ storeName: input.storeName?.trim() || null, purchasedOn: input.purchasedOn || null })
    .where(eq(receipts.id, receiptId));
}

export async function updateReceiptItem(
  householdId: string,
  itemId: string,
  input: Partial<Pick<ReceiptItemReview, "rawName" | "quantity" | "price" | "productId" | "kind" | "included" | "bestBefore" | "locationId" | "unitId">>,
) {
  const db = getDb();
  const [row] = await db
    .select({ item: receiptItems, status: receipts.status })
    .from(receiptItems)
    .innerJoin(receipts, eq(receipts.id, receiptItems.receiptId))
    .where(and(eq(receiptItems.id, itemId), eq(receipts.householdId, householdId)))
    .limit(1);
  if (!row) throw new ReceiptError("הפריט לא נמצא");
  if (row.status !== "review") throw new ReceiptError("הקבלה כבר אושרה");
  if (input.productId) {
    const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, input.productId), eq(products.householdId, householdId))).limit(1);
    if (!p) throw new ReceiptError("המוצר לא נמצא");
  }
  if (input.quantity !== undefined && !(input.quantity > 0)) throw new ReceiptError("הכמות חייבת להיות גדולה מאפס");
  if (input.unitId) {
    const [u] = await db.select({ id: units.id }).from(units).where(and(eq(units.id, input.unitId), eq(units.householdId, householdId))).limit(1);
    if (!u) throw new ReceiptError("היחידה לא נמצאה");
  }
  const patch: Record<string, unknown> = { ...input };
  if (input.rawName !== undefined) {
    const n = input.rawName.trim();
    if (!n) throw new ReceiptError("חסר שם פריט");
    patch.rawName = n.slice(0, 120);
  }
  await db.update(receiptItems).set(patch).where(eq(receiptItems.id, itemId));
}

export async function addReceiptItem(householdId: string, receiptId: string, name: string, quantity = 1, unitHint: UnitHint = "unit") {
  const { receipt, items } = await getReceipt(householdId, receiptId);
  if (receipt.status !== "review") throw new ReceiptError("הקבלה כבר אושרה");
  const n = name.trim();
  if (!n) throw new ReceiptError("חסר שם פריט");
  const db = getDb();
  const catalog = await db.select({ id: products.id, name: products.name, defaultLocationId: products.defaultLocationId, unitId: products.unitId }).from(products).where(eq(products.householdId, householdId));
  const match = matchProduct(n, catalog);
  const hintUnits = await ensureHintUnits(householdId);
  const line = defaultLineUnit({
    hint: unitHint,
    quantity: quantity > 0 ? quantity : 1,
    productUnitId: match?.unitId,
    hintUnitId: hintUnits.idFor(unitHint),
    units: hintUnits.units,
  });
  const [row] = await db
    .insert(receiptItems)
    .values({
      receiptId,
      position: items.length,
      rawName: n.slice(0, 120),
      quantity: line.quantity,
      unitId: line.unitId,
      productId: match?.id ?? null,
      locationId: match?.defaultLocationId ?? null,
      kind: !match && isHouseholdItemName(n) ? "household" : "food",
    })
    .returning();
  return row;
}

export async function deleteReceiptItem(householdId: string, itemId: string) {
  const db = getDb();
  const [row] = await db
    .select({ id: receiptItems.id })
    .from(receiptItems)
    .innerJoin(receipts, eq(receipts.id, receiptItems.receiptId))
    .where(and(eq(receiptItems.id, itemId), eq(receipts.householdId, householdId), eq(receipts.status, "review")))
    .limit(1);
  if (!row) throw new ReceiptError("הפריט לא נמצא");
  await db.delete(receiptItems).where(eq(receiptItems.id, itemId));
}

export async function discardReceipt(householdId: string, receiptId: string) {
  await getReceipt(householdId, receiptId);
  await getDb().delete(receipts).where(and(eq(receipts.id, receiptId), eq(receipts.householdId, householdId)));
}

async function storeIdByName(householdId: string, name: string | null) {
  if (!name) return null;
  const db = getDb();
  const [s] = await db.select().from(stores).where(and(eq(stores.householdId, householdId), eq(stores.name, name))).limit(1);
  if (s) return s.id;
  const [created] = await db.insert(stores).values({ householdId, name }).returning();
  return created.id;
}

/**
 * Confirms a reviewed receipt (SHL-114): creates products for unmatched food items that
 * are marked "create", adds food items to stock with the reviewed expiry and location,
 * records prices, links barcodes, and removes bought products from the shopping lists.
 */
export async function confirmReceipt(
  householdId: string,
  receiptId: string,
  userId: string | null,
  opts: { createMissing?: boolean; removeFromShopping?: boolean } = {},
) {
  const db = getDb();
  const { receipt, items } = await getReceipt(householdId, receiptId);
  if (receipt.status !== "review") throw new ReceiptError("הקבלה כבר אושרה");
  const storeId = await storeIdByName(householdId, receipt.storeName);
  const purchasedAt = receipt.purchasedOn ? parseDateInput(receipt.purchasedOn) : null;
  let added = 0;
  let created = 0;
  let skipped = 0;
  let removedFromShopping = 0;
  const productIds: string[] = [];
  const conversions = items.some((i) => i.unitId)
    ? await db.select().from(unitConversions).where(eq(unitConversions.householdId, householdId))
    : [];

  for (const item of items) {
    if (!item.included || item.kind === "household") {
      skipped++;
      continue;
    }
    let productId = item.productId;
    let productUnitId: string | null = null;
    if (!productId) {
      if (opts.createMissing === false) {
        skipped++;
        continue;
      }
      const p = await createProduct(householdId, {
        name: item.rawName,
        defaultLocationId: item.locationId ?? undefined,
        barcode: item.barcode ?? undefined,
        unitId: item.unitId ?? undefined,
      });
      productId = p.id;
      productUnitId = p.unitId;
      created++;
    } else {
      const [existingProduct] = await db.select({ unitId: products.unitId }).from(products).where(and(eq(products.id, productId), eq(products.householdId, householdId))).limit(1);
      productUnitId = existingProduct?.unitId ?? null;
    }
    if (item.productId && item.barcode) {
      const existing = await db.select().from(barcodes).where(and(eq(barcodes.householdId, householdId), eq(barcodes.code, item.barcode)));
      if (!existing.length) await db.insert(barcodes).values({ householdId, productId, code: item.barcode, source: "manual" });
    }
    const stock = resolveStockQuantity({
      quantity: item.quantity,
      lineUnitId: item.unitId,
      productUnitId,
      convert: (q, from, to) => convertQuantity(conversions, q, from, to, productId),
    });
    if (stock.setProductUnitId) {
      await db.update(products).set({ unitId: stock.setProductUnitId }).where(and(eq(products.id, productId), eq(products.householdId, householdId)));
    }
    await purchaseStock(householdId, {
      productId,
      quantity: stock.quantity,
      locationId: item.locationId ?? undefined,
      bestBefore: item.bestBefore ? parseDateInput(item.bestBefore) : undefined,
      // Receipt lines store the line total. Stock prices are per unit.
      price: item.price != null && stock.quantity > 0 ? item.price / stock.quantity : (item.price ?? null),
      storeId,
      purchasedAt,
      userId,
      note: "מקבלה" + (receipt.storeName ? " · " + receipt.storeName : ""),
    });
    await db.update(receiptItems).set({ productId }).where(eq(receiptItems.id, item.id));
    productIds.push(productId);
    added++;
  }

  if (opts.removeFromShopping !== false && productIds.length) {
    const lists = await db.select({ id: shoppingLists.id }).from(shoppingLists).where(eq(shoppingLists.householdId, householdId));
    if (lists.length) {
      const open = await db
        .select({ id: shoppingItems.id })
        .from(shoppingItems)
        .where(and(inArray(shoppingItems.listId, lists.map((l) => l.id)), inArray(shoppingItems.productId, productIds), isNull(shoppingItems.checkedAt)));
      const checked = await db
        .select({ id: shoppingItems.id })
        .from(shoppingItems)
        .where(and(inArray(shoppingItems.listId, lists.map((l) => l.id)), inArray(shoppingItems.productId, productIds)));
      const ids = [...new Set([...open, ...checked].map((r) => r.id))];
      if (ids.length) {
        await db.delete(shoppingItems).where(inArray(shoppingItems.id, ids));
        removedFromShopping = ids.length;
      }
    }
  }

  await db.update(receipts).set({ status: "confirmed", confirmedAt: new Date() }).where(eq(receipts.id, receiptId));
  return { added, created, skipped, removedFromShopping };
}

export { locations };
