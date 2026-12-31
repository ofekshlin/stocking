// Receipts (SHL-112..SHL-114): draft receipts awaiting review, item matching and
// confirmation into stock. Nothing enters stock before the user confirms the review screen.
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { barcodes, categories, locations, products, receiptItems, receipts, shoppingItems, shoppingLists, stores } from "@/db/schema";
import { createProduct } from "./catalog";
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
  const catalog = await db.select({ id: products.id, name: products.name, defaultLocationId: products.defaultLocationId, categoryId: products.categoryId, shelf: products.defaultShelfLifeDays }).from(products).where(eq(products.householdId, householdId));
  const cats = await db.select().from(categories).where(eq(categories.householdId, householdId));
  const codeMap = await barcodeProductMap(householdId, input.parsed.items.map((i) => i.barcode).filter((c): c is string => Boolean(c)));
  const base = input.parsed.purchasedOn ? parseDateInput(input.parsed.purchasedOn) ?? new Date() : new Date();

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
        return {
          receiptId: receipt.id,
          position: idx,
          rawName: item.name.slice(0, 120),
          barcode: item.barcode,
          quantity: item.quantity,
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
  input: Partial<Pick<ReceiptItemReview, "rawName" | "quantity" | "price" | "productId" | "kind" | "included" | "bestBefore" | "locationId">>,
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
  const patch: Record<string, unknown> = { ...input };
  if (input.rawName !== undefined) {
    const n = input.rawName.trim();
    if (!n) throw new ReceiptError("חסר שם פריט");
    patch.rawName = n.slice(0, 120);
  }
  await db.update(receiptItems).set(patch).where(eq(receiptItems.id, itemId));
}

export async function addReceiptItem(householdId: string, receiptId: string, name: string, quantity = 1) {
  const { receipt, items } = await getReceipt(householdId, receiptId);
  if (receipt.status !== "review") throw new ReceiptError("הקבלה כבר אושרה");
  const n = name.trim();
  if (!n) throw new ReceiptError("חסר שם פריט");
  const db = getDb();
  const catalog = await db.select({ id: products.id, name: products.name, defaultLocationId: products.defaultLocationId }).from(products).where(eq(products.householdId, householdId));
  const match = matchProduct(n, catalog);
  const [row] = await db
    .insert(receiptItems)
    .values({
      receiptId,
      position: items.length,
      rawName: n.slice(0, 120),
      quantity: quantity > 0 ? quantity : 1,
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

  for (const item of items) {
    if (!item.included || item.kind === "household") {
      skipped++;
      continue;
    }
    let productId = item.productId;
    if (!productId) {
      if (opts.createMissing === false) {
        skipped++;
        continue;
      }
      const p = await createProduct(householdId, { name: item.rawName, defaultLocationId: item.locationId ?? undefined, barcode: item.barcode ?? undefined });
      productId = p.id;
      created++;
    } else if (item.barcode) {
      const existing = await db.select().from(barcodes).where(and(eq(barcodes.householdId, householdId), eq(barcodes.code, item.barcode)));
      if (!existing.length) await db.insert(barcodes).values({ householdId, productId, code: item.barcode, source: "manual" });
    }
    await purchaseStock(householdId, {
      productId,
      quantity: item.quantity,
      locationId: item.locationId ?? undefined,
      bestBefore: item.bestBefore ? parseDateInput(item.bestBefore) : undefined,
      // Receipt lines store the line total. Stock prices are per unit.
      price: item.price != null && item.quantity > 0 ? item.price / item.quantity : (item.price ?? null),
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
