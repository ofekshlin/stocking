// Quantity and price formatting for Hebrew UI.

const SINGULAR: Record<string, string> = {
  "יח׳": "יח׳",
  "חבילות": "חבילה",
  "קרטונים": "קרטון",
};

export function formatNumber(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

/** "2 קרטונים", "1 קרטון", "200 גרם". */
export function formatQty(quantity: number, unit?: string | null, plural?: string | null): string {
  const n = formatNumber(quantity);
  if (!unit) return n;
  if (quantity === 1) return n + " " + (SINGULAR[unit] ?? unit);
  const p = plural ?? unit;
  return n + " " + p;
}

export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined) return "—";
  return "₪" + (Math.round(price * 100) / 100).toFixed(2).replace(/\.00$/, "");
}
