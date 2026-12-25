// Barcode lookup (SHL-111): household barcodes first, then the shared Israeli
// barcode table (imported later from price-transparency files), then Open Food Facts.
import { and, eq, isNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import { barcodes, products } from "@/db/schema";

export interface BarcodeMatch {
  code: string;
  productId: string | null;
  name: string | null;
  brand: string | null;
  imageUrl: string | null;
  source: "household" | "israeli" | "openfoodfacts";
}

export function normalizeBarcode(code: string): string | null {
  const c = code.replace(/\s|-/g, "");
  return /^\d{6,14}$/.test(c) ? c : null;
}

async function lookupOpenFoodFacts(code: string): Promise<BarcodeMatch | null> {
  try {
    const res = await fetch(
      "https://world.openfoodfacts.org/api/v2/product/" + code + ".json?fields=product_name,product_name_he,brands,image_front_small_url,image_url",
      { headers: { "User-Agent": "Stocking/0.1 (https://github.com/ofekshlin/stocking)" }, signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: number; product?: { product_name?: string; product_name_he?: string; brands?: string; image_front_small_url?: string; image_url?: string } };
    if (data.status !== 1 || !data.product) return null;
    const p = data.product;
    const name = p.product_name_he || p.product_name || null;
    if (!name) return null;
    return { code, productId: null, name, brand: p.brands ?? null, imageUrl: p.image_front_small_url || p.image_url || null, source: "openfoodfacts" };
  } catch {
    return null;
  }
}

export async function lookupBarcode(householdId: string, rawCode: string): Promise<BarcodeMatch | null> {
  const code = normalizeBarcode(rawCode);
  if (!code) return null;
  const db = getDb();
  const rows = await db
    .select({ b: barcodes, productName: products.name, productImage: products.imageUrl, productHousehold: products.householdId })
    .from(barcodes)
    .leftJoin(products, eq(products.id, barcodes.productId))
    .where(and(eq(barcodes.code, code), or(eq(barcodes.householdId, householdId), isNull(barcodes.householdId))));
  const own = rows.find((r) => r.b.householdId === householdId && r.b.productId && r.productHousehold === householdId);
  if (own) return { code, productId: own.b.productId, name: own.productName, brand: own.b.brand, imageUrl: own.productImage, source: "household" };
  const shared = rows.find((r) => r.b.householdId === null);
  if (shared) return { code, productId: null, name: shared.b.name, brand: shared.b.brand, imageUrl: null, source: "israeli" };
  return lookupOpenFoodFacts(code);
}

/** Links a barcode to a household product. */
export async function linkBarcode(householdId: string, productId: string, rawCode: string) {
  const code = normalizeBarcode(rawCode);
  if (!code) return;
  const db = getDb();
  const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.householdId, householdId))).limit(1);
  if (!p) return;
  const existing = await db.select().from(barcodes).where(and(eq(barcodes.code, code), eq(barcodes.householdId, householdId)));
  if (existing.length) {
    await db.update(barcodes).set({ productId }).where(eq(barcodes.id, existing[0].id));
  } else {
    await db.insert(barcodes).values({ householdId, productId, code, source: "manual" });
  }
}
