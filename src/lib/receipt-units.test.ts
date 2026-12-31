import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parseReceiptLine } from "./receipt-parser";
import { parsePairzonRuns } from "./pairzon-receipt";
import fixture from "./pairzon-receipt.fixture.json";
import type { PdfTextRun } from "./pairzon-pdf";
import { defaultLineUnit, findUnitForHint, isMeasuredUnit, resolveStockQuantity } from "./receipt-units";

const dir = mkdtempSync(join(tmpdir(), "stocking-receipt-units-test-"));
process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");

describe("parser unit hints (SHL-146)", () => {
  it("marks weight lines as kg and other lines as units", () => {
    expect(parseReceiptLine('בצל 0.97 ק"ג                        6.69')).toMatchObject({ name: "בצל", quantity: 0.97, unitHint: "kg" });
    expect(parseReceiptLine("עגבניות 0.532 ק״ג                        6.86")).toMatchObject({ quantity: 0.532, unitHint: "kg" });
    expect(parseReceiptLine("תפוחי אדמה 1.5 קילו 4.90")).toMatchObject({ unitHint: "kg" });
    expect(parseReceiptLine("2 X 5.90 לחם אחיד פרוס                 11.80")).toMatchObject({ quantity: 2, unitHint: "unit" });
    expect(parseReceiptLine("חלב תנובה 3% 1 ליטר        6.90")).toMatchObject({ quantity: 1, unitHint: "unit" });
  });

  it("marks Pairzon weighed lines (ק\"ג under the quantity) as kg", () => {
    const parsed = parsePairzonRuns(fixture as PdfTextRun[]);
    expect(parsed.items.find((i) => i.name.includes("המבורגר"))).toMatchObject({ quantity: 1.11, unitHint: "kg" });
    expect(parsed.items.find((i) => i.name === "בצל")).toMatchObject({ quantity: 0.97, unitHint: "kg" });
    expect(parsed.items.find((i) => i.name.includes("מוצרלה 2 לפיצה"))).toMatchObject({ quantity: 2, unitHint: "unit" });
  });
});

describe("unit resolution", () => {
  const list = [
    { id: "u-kg", name: 'ק"ג', pluralName: null },
    { id: "u-pc", name: "יחידה", pluralName: "יח׳" },
    { id: "u-pack", name: "חבילה", pluralName: "חבילות" },
    { id: "u-g", name: "גרם", pluralName: "גר׳" },
  ];
  it("matches existing units by their different spellings", () => {
    expect(findUnitForHint(list, "kg")?.id).toBe("u-kg");
    expect(findUnitForHint([{ id: "k", name: "קילו" }], "kg")?.id).toBe("k");
    expect(findUnitForHint([{ id: "k", name: "ק״ג" }], "kg")?.id).toBe("k");
    expect(findUnitForHint(list, "unit")?.id).toBe("u-pc");
    expect(findUnitForHint([{ id: "p", name: "יח'" }], "unit")?.id).toBe("p");
    expect(findUnitForHint([{ id: "x", name: "חבילה" }], "kg")).toBeNull();
  });
  it("knows which units are measured", () => {
    expect(isMeasuredUnit(list[0])).toBe(true);
    expect(isMeasuredUnit(list[3])).toBe(true);
    expect(isMeasuredUnit(list[1])).toBe(false);
    expect(isMeasuredUnit(list[2])).toBe(false);
  });
  it("defaults to the matched product's unit, resetting a weight to 1 for counted units", () => {
    expect(defaultLineUnit({ hint: "kg", quantity: 0.97, productUnitId: "u-pc", hintUnitId: "u-kg", units: list })).toEqual({ unitId: "u-pc", quantity: 1 });
    expect(defaultLineUnit({ hint: "kg", quantity: 0.97, productUnitId: "u-kg", hintUnitId: "u-kg", units: list })).toEqual({ unitId: "u-kg", quantity: 0.97 });
    expect(defaultLineUnit({ hint: "kg", quantity: 1.2, productUnitId: null, hintUnitId: "u-kg", units: list })).toEqual({ unitId: "u-kg", quantity: 1.2 });
    expect(defaultLineUnit({ hint: "unit", quantity: 2, productUnitId: null, hintUnitId: "u-pc", units: list })).toEqual({ unitId: "u-pc", quantity: 2 });
    expect(defaultLineUnit({ hint: "unit", quantity: 2, productUnitId: "u-pack", hintUnitId: "u-pc", units: list })).toEqual({ unitId: "u-pack", quantity: 2 });
  });
  it("resolves stock quantity on confirm", () => {
    const conv = (q: number, from: string, to: string) => (from === "u-kg" && to === "u-g" ? q * 1000 : null);
    expect(resolveStockQuantity({ quantity: 2, lineUnitId: "u-pc", productUnitId: null, convert: conv })).toEqual({ quantity: 2, setProductUnitId: "u-pc", converted: false });
    expect(resolveStockQuantity({ quantity: 2, lineUnitId: "u-pc", productUnitId: "u-pc", convert: conv })).toEqual({ quantity: 2, setProductUnitId: null, converted: false });
    expect(resolveStockQuantity({ quantity: 1.5, lineUnitId: "u-kg", productUnitId: "u-g", convert: conv })).toEqual({ quantity: 1500, setProductUnitId: null, converted: true });
    expect(resolveStockQuantity({ quantity: 3, lineUnitId: "u-pc", productUnitId: "u-pack", convert: conv })).toEqual({ quantity: 3, setProductUnitId: null, converted: false });
    expect(resolveStockQuantity({ quantity: 3, lineUnitId: null, productUnitId: "u-pack", convert: conv })).toEqual({ quantity: 3, setProductUnitId: null, converted: false });
  });
});

describe("receipt drafts and confirmation with units", () => {
  let hid = "";
  let r: typeof import("./receipts");
  let c: typeof import("./catalog");
  let db: ReturnType<(typeof import("@/db"))["getDb"]>;
  let schema: typeof import("@/db/schema");
  const unitId = async (name: string) => (await c.listUnits(hid)).find((u) => u.name === name)!.id;

  beforeAll(async () => {
    const { createClient } = await import("@libsql/client");
    const { drizzle } = await import("drizzle-orm/libsql");
    const { migrate } = await import("drizzle-orm/libsql/migrator");
    await migrate(drizzle(createClient({ url: process.env.TURSO_DATABASE_URL! })), { migrationsFolder: "./drizzle" });
    db = (await import("@/db")).getDb();
    schema = await import("@/db/schema");
    await db.insert(schema.user).values({ id: "u1", name: "User", email: "u1@example.com" });
    const h = await import("./households");
    hid = (await h.createHousehold("u1", "בית")).id;
    c = await import("./catalog");
    await c.ensureHouseholdDefaults(hid);
    r = await import("./receipts");
  });

  const text = 'אושר עד\nהמבורגר 1.11 ק"ג        89.01\nבצל 0.97 ק"ג        6.69\n2 X 5.90 לחם אחיד פרוס   11.80\n';

  it("stores kg for weighed lines and יחידה otherwise, preferring a matched product's unit", async () => {
    const { parseReceiptText } = await import("./receipt-parser");
    const pc = await unitId("יחידה");
    const kg = await unitId("ק״ג");
    // The user tracks onions by the piece.
    await c.createProduct(hid, { name: "בצל", unitId: pc });
    const receipt = await r.createReceiptDraft(hid, "u1", { source: "text", extraction: "plain-text", parsed: parseReceiptText(text) });
    const { items } = await r.getReceipt(hid, receipt.id);
    const burger = items.find((i) => i.rawName.includes("המבורגר"))!;
    const onion = items.find((i) => i.rawName === "בצל")!;
    const bread = items.find((i) => i.rawName.includes("לחם"))!;
    expect(burger).toMatchObject({ quantity: 1.11, unitId: kg });
    expect(onion.unitId).toBe(pc);
    expect(onion.quantity).toBe(1);
    expect(bread).toMatchObject({ quantity: 2, unitId: pc });
  });

  it("creates new products with the chosen unit and adds stock in it", async () => {
    const { parseReceiptText } = await import("./receipt-parser");
    const pc = await unitId("יחידה");
    const receipt = await r.createReceiptDraft(hid, "u1", { source: "text", extraction: "plain-text", parsed: parseReceiptText(text) });
    const { items } = await r.getReceipt(hid, receipt.id);
    const burger = items.find((i) => i.rawName.includes("המבורגר"))!;
    // The user switches the burger from kg to units and sets 2.
    await r.updateReceiptItem(hid, burger.id, { unitId: pc, quantity: 2 });
    await r.confirmReceipt(hid, receipt.id, "u1");
    const { eq } = await import("drizzle-orm");
    const [p] = await db.select().from(schema.products).where(eq(schema.products.id, (await r.getReceipt(hid, receipt.id)).items.find((i) => i.id === burger.id)!.productId!));
    expect(p.unitId).toBe(pc);
    const batches = await db.select().from(schema.stockBatches).where(eq(schema.stockBatches.productId, p.id));
    expect(batches.reduce((s, b) => s + b.quantity, 0)).toBe(2);
  });

  it("rejects a unit from another household", async () => {
    const { parseReceiptText } = await import("./receipt-parser");
    const receipt = await r.createReceiptDraft(hid, "u1", { source: "text", extraction: "plain-text", parsed: parseReceiptText("בצל 1\n") });
    const { items } = await r.getReceipt(hid, receipt.id);
    await expect(r.updateReceiptItem(hid, items[0].id, { unitId: "not-a-unit" })).rejects.toThrow();
  });

  it("gives an existing product without a unit the chosen unit, and converts when a conversion exists", async () => {
    const { parseReceiptText } = await import("./receipt-parser");
    const kg = await unitId("ק״ג");
    const g = await unitId("גרם");
    const noUnit = await c.createProduct(hid, { name: "קבב ביתי" });
    const grams = await c.createProduct(hid, { name: "פטריות", unitId: g });
    const receipt = await r.createReceiptDraft(hid, "u1", {
      source: "text",
      extraction: "plain-text",
      parsed: parseReceiptText('קבב ביתי 0.8 ק"ג 40.00\nפטריות 0.5 ק"ג 15.00\n'),
    });
    let { items } = await r.getReceipt(hid, receipt.id);
    await r.updateReceiptItem(hid, items.find((i) => i.rawName === "קבב ביתי")!.id, { productId: noUnit.id, unitId: kg });
    await r.updateReceiptItem(hid, items.find((i) => i.rawName === "פטריות")!.id, { productId: grams.id, unitId: kg });
    await r.confirmReceipt(hid, receipt.id, "u1");
    const { eq } = await import("drizzle-orm");
    const [k] = await db.select().from(schema.products).where(eq(schema.products.id, noUnit.id));
    expect(k.unitId).toBe(kg);
    const gb = await db.select().from(schema.stockBatches).where(eq(schema.stockBatches.productId, grams.id));
    expect(gb.reduce((s, b) => s + b.quantity, 0)).toBe(500);
    ({ items } = await r.getReceipt(hid, receipt.id));
    expect(items).toHaveLength(2);
  });
});
