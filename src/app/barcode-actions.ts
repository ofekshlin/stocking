"use server";

import { requireLiveViewer } from "@/lib/viewer";
import { lookupBarcode, normalizeBarcode, type BarcodeMatch } from "@/lib/barcodes";
import { listProducts } from "@/lib/catalog";

export interface BarcodeLookupResult {
  ok: boolean;
  message?: string;
  code?: string;
  match?: BarcodeMatch | null;
  suggestions?: { id: string; name: string }[];
}

export async function lookupBarcodeAction(code: string): Promise<BarcodeLookupResult> {
  const v = await requireLiveViewer();
  const normalized = normalizeBarcode(code);
  if (!normalized) return { ok: false, message: "ברקוד לא תקין. הזינו 6 עד 14 ספרות." };
  const match = await lookupBarcode(v.household.id, normalized);
  let suggestions: { id: string; name: string }[] = [];
  if (!match?.productId) {
    const all = await listProducts(v.household.id);
    const words = (match?.name ?? "").split(/\s+/).filter((w) => w.length > 2);
    suggestions = all
      .filter((p) => words.some((w) => p.product.name.includes(w)))
      .slice(0, 5)
      .map((p) => ({ id: p.product.id, name: p.product.name }));
    if (!suggestions.length) suggestions = all.slice(0, 0).map((p) => ({ id: p.product.id, name: p.product.name }));
  }
  return { ok: true, code: normalized, match, suggestions };
}
