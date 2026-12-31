// Receipt line units (SHL-146): parsers report whether a line was sold by weight (kg)
// or by count, and the draft resolves that hint to one of the household's units.

export type UnitHint = "kg" | "unit";

export interface UnitLike {
  id: string;
  name: string;
  pluralName?: string | null;
}

/** Normalizes a unit name for comparison: strips quotes (״ " ׳ '), spaces and case. */
export function normalizeUnitName(name: string): string {
  return name
    .replace(/[\u05F4\u201C\u201D"״]/g, "")
    .replace(/[\u05F3\u2018\u2019'׳]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

const KG_NAMES = new Set(["קג", "קילו", "קילוגרם", "קילוגרמים", "kg", "kgs", "kilo", "kilos", "kilogram"]);
const GRAM_NAMES = new Set(["גרם", "גר", "g", "gr", "gram", "grams"]);
const LITER_NAMES = new Set(["ליטר", "ליטרים", "l", "lt", "liter", "litre"]);
const ML_NAMES = new Set(["מל", "מיליליטר", "ml"]);
const PIECE_NAMES = new Set(["יחידה", "יחידות", "יח", "unit", "units", "pc", "pcs"]);

function namesOf(u: UnitLike): string[] {
  return [u.name, u.pluralName ?? ""].filter(Boolean).map(normalizeUnitName);
}

/** Weight or volume units are measured; everything else (יחידה, חבילה, בקבוק...) is counted. */
export function isMeasuredUnit(u: UnitLike | null | undefined): boolean {
  if (!u) return false;
  return namesOf(u).some((n) => KG_NAMES.has(n) || GRAM_NAMES.has(n) || LITER_NAMES.has(n) || ML_NAMES.has(n));
}

export function isKgUnit(u: UnitLike | null | undefined): boolean {
  return Boolean(u && namesOf(u).some((n) => KG_NAMES.has(n)));
}

function findByNames(list: UnitLike[], names: Set<string>): UnitLike | null {
  return list.find((u) => namesOf(u).some((n) => names.has(n))) ?? null;
}

/** Finds the household unit matching a parser hint, e.g. ק"ג / קילו for kg, יחידה / יח' for units. */
export function findUnitForHint(list: UnitLike[], hint: UnitHint): UnitLike | null {
  return findByNames(list, hint === "kg" ? KG_NAMES : PIECE_NAMES);
}

/** Name used when the household has no unit for the hint yet. */
export const HINT_UNIT_DEFAULTS: Record<UnitHint, { name: string; pluralName: string | null }> = {
  kg: { name: "ק״ג", pluralName: null },
  unit: { name: "יחידה", pluralName: "יח׳" },
};

/**
 * Picks the default unit and quantity for a new receipt line.
 * - A line matched to a product that has a unit defaults to the product's unit.
 * - Otherwise the parser hint decides (kg for weight lines, יחידה otherwise).
 * - A weight quantity (e.g. 0.97) shown in a counted unit makes no sense, so it becomes 1,
 *   which the user can still edit on the review screen.
 */
export function defaultLineUnit(input: {
  hint: UnitHint;
  quantity: number;
  productUnitId: string | null | undefined;
  hintUnitId: string | null;
  units: UnitLike[];
}): { unitId: string | null; quantity: number } {
  const productUnit = input.productUnitId ? input.units.find((u) => u.id === input.productUnitId) : undefined;
  const unitId = productUnit ? productUnit.id : input.hintUnitId;
  const chosen = unitId ? input.units.find((u) => u.id === unitId) : undefined;
  const quantity = input.hint === "kg" && chosen && !isMeasuredUnit(chosen) ? 1 : input.quantity;
  return { unitId: unitId ?? null, quantity };
}

/**
 * Decides how a confirmed line is added to stock.
 * - New product, or existing product without a unit: the product gets the chosen unit and the
 *   quantity is added as reviewed.
 * - Same unit: added as reviewed.
 * - Different units with a conversion: quantity (and unit price) converted into the product's unit.
 * - Different units without a conversion: the quantity is added as-is in the product's unit
 *   (no reliable way to convert), and the product keeps its unit.
 */
export function resolveStockQuantity(input: {
  quantity: number;
  lineUnitId: string | null;
  productUnitId: string | null;
  convert: (quantity: number, fromUnitId: string, toUnitId: string) => number | null;
}): { quantity: number; setProductUnitId: string | null; converted: boolean } {
  const { quantity, lineUnitId, productUnitId } = input;
  if (!lineUnitId) return { quantity, setProductUnitId: null, converted: false };
  if (!productUnitId) return { quantity, setProductUnitId: lineUnitId, converted: false };
  if (productUnitId === lineUnitId) return { quantity, setProductUnitId: null, converted: false };
  const converted = input.convert(quantity, lineUnitId, productUnitId);
  if (converted !== null && converted > 0) {
    return { quantity: Math.round(converted * 1000) / 1000, setProductUnitId: null, converted: true };
  }
  return { quantity, setProductUnitId: null, converted: false };
}
