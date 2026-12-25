import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "stocking-stock-test-"));
process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");

let h: typeof import("@/lib/households");
let c: typeof import("@/lib/catalog");
let s: typeof import("@/lib/stock");

let hid = "";
let otherHid = "";

beforeAll(async () => {
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(drizzle(createClient({ url: process.env.TURSO_DATABASE_URL! })), { migrationsFolder: "./drizzle" });
  const { getDb } = await import("@/db");
  const { user } = await import("@/db/schema");
  for (const id of ["a", "b"]) await getDb().insert(user).values({ id, name: "User " + id, email: id + "@example.com" });
  h = await import("@/lib/households");
  c = await import("@/lib/catalog");
  s = await import("@/lib/stock");
  hid = (await h.createHousehold("a", "בית א")).id;
  otherHid = (await h.createHousehold("b", "בית ב")).id;
  await c.ensureHouseholdDefaults(hid);
  await c.ensureHouseholdDefaults(otherHid);
});

async function loc(name: string, household = hid) {
  return (await c.listLocations(household)).find((l) => l.name === name)!;
}

describe("catalog", () => {
  it("seeds default locations, units, categories and stores", async () => {
    const locs = await c.listLocations(hid);
    expect(locs.map((l) => l.name)).toEqual(["מקרר", "מקפיא", "מזווה", "מטבח", "מחסן"]);
    expect(locs.find((l) => l.name === "מקפיא")?.isFreezer).toBe(true);
    expect((await c.listUnits(hid)).length).toBeGreaterThan(5);
    expect((await c.listStores(hid)).length).toBeGreaterThan(2);
  });

  it("adds custom locations and rejects duplicates", async () => {
    await c.createLocation(hid, { name: "ארון תבלינים", emoji: "🧂" });
    await expect(c.createLocation(hid, { name: "ארון תבלינים" })).rejects.toThrow();
  });

  it("quick-adds basics once", async () => {
    expect(await c.quickAddProducts(hid, ["מלח", "ביצים"])).toBe(2);
    expect(await c.quickAddProducts(hid, ["מלח"])).toBe(0);
  });

  it("converts units generically, in reverse, and per product", async () => {
    const units = await c.listUnits(hid);
    const kg = units.find((u) => u.name === "ק״ג")!;
    const g = units.find((u) => u.name === "גרם")!;
    const conv = await c.listConversions(hid);
    expect(c.convertQuantity(conv, 1.5, kg.id, g.id)).toBe(1500);
    expect(c.convertQuantity(conv, 500, g.id, kg.id)).toBe(0.5);
    const pack = units.find((u) => u.name === "חבילה")!;
    const unit = units.find((u) => u.name === "יחידה")!;
    expect(c.convertQuantity(conv, 1, pack.id, unit.id)).toBeNull();
    const p = await c.createProduct(hid, { name: "ביצים תבנית", unitId: unit.id });
    await c.createConversion(hid, { fromUnitId: pack.id, toUnitId: unit.id, factor: 12, productId: p.id });
    const conv2 = await c.listConversions(hid);
    expect(c.convertQuantity(conv2, 2, pack.id, unit.id, p.id)).toBe(24);
    expect(c.convertQuantity(conv2, 2, pack.id, unit.id, "other")).toBeNull();
  });
});

describe("stock", () => {
  it("purchases with default shelf life, consumes FEFO and logs movements", async () => {
    const p = await c.createProduct(hid, { name: "יוגורט", defaultShelfLifeDays: 10, defaultLocationId: (await loc("מקרר")).id });
    await s.purchaseStock(hid, { productId: p.id, quantity: 2, userId: "a" });
    const later = new Date(Date.now() + 20 * 86_400_000);
    await s.purchaseStock(hid, { productId: p.id, quantity: 1, bestBefore: later, userId: "a" });
    let batches = await s.listBatches(hid, p.id);
    expect(batches).toHaveLength(2);
    expect(batches[0].daysLeft).toBeGreaterThanOrEqual(9);
    await s.consumeStock(hid, { productId: p.id, quantity: 2, userId: "a" });
    batches = await s.listBatches(hid, p.id);
    expect(batches).toHaveLength(1);
    expect(batches[0].bestBefore?.getTime()).toBe(later.getTime());
    const item = (await s.getInventory(hid)).find((i) => i.id === p.id)!;
    expect(item.quantity).toBe(1);
    const moves = await s.listMovements(hid, { productId: p.id });
    expect(moves.map((m) => m.type)).toEqual(["consume", "purchase", "purchase"]);
  });

  it("refuses to consume more than available", async () => {
    const p = await c.createProduct(hid, { name: "גבינה" });
    await s.purchaseStock(hid, { productId: p.id, quantity: 1 });
    await expect(s.consumeStock(hid, { productId: p.id, quantity: 3 })).rejects.toThrow();
  });

  it("opens one package from a batch, applies days after opening and moves it", async () => {
    const kitchen = await loc("מטבח");
    const p = await c.createProduct(hid, { name: "ריבה", daysAfterOpening: 3, openLocationId: kitchen.id, defaultShelfLifeDays: 300 });
    await s.purchaseStock(hid, { productId: p.id, quantity: 3 });
    const [batch] = await s.listBatches(hid, p.id);
    await s.openBatch(hid, batch.id);
    const batches = await s.listBatches(hid, p.id);
    expect(batches).toHaveLength(2);
    const opened = batches.find((b) => b.openedAt)!;
    expect(opened.quantity).toBe(1);
    expect(opened.locationId).toBe(kitchen.id);
    expect(opened.effectiveReason).toBe("opened");
    expect(batches.find((b) => !b.openedAt)!.quantity).toBe(2);
  });

  it("moves, counts, freezes and thaws", async () => {
    const freezer = await loc("מקפיא");
    const p = await c.createProduct(hid, { name: "לחם", daysAfterFreezing: 90, daysAfterThawing: 3, defaultLocationId: (await loc("מטבח")).id });
    await s.purchaseStock(hid, { productId: p.id, quantity: 2 });
    let [batch] = await s.listBatches(hid, p.id);
    await s.moveBatch(hid, { batchId: batch.id, toLocationId: freezer.id, quantity: 1 });
    let batches = await s.listBatches(hid, p.id);
    expect(batches).toHaveLength(2);
    const frozenBatch = batches.find((b) => b.locationId === freezer.id)!;
    expect(frozenBatch.frozen).toBe(true);

    await s.setFrozen(hid, { batchId: batches.find((b) => !b.frozen)!.id, frozen: true });
    batches = await s.listBatches(hid, p.id);
    expect(batches.every((b) => b.frozen)).toBe(true);
    await s.setFrozen(hid, { batchId: batches[0].id, frozen: false });
    [batch] = await s.listBatches(hid, p.id);
    expect((await s.listBatches(hid, p.id)).some((b) => b.thawedAt)).toBe(true);

    const { diff } = await s.countStock(hid, { productId: p.id, counted: 5 });
    expect(diff).toBe(3);
    expect((await s.getInventory(hid)).find((i) => i.id === p.id)!.quantity).toBe(5);
  });

  it("blocks freezing products marked do-not-freeze", async () => {
    const p = await c.createProduct(hid, { name: "חסה", doNotFreeze: true });
    await s.purchaseStock(hid, { productId: p.id, quantity: 1 });
    const [b] = await s.listBatches(hid, p.id);
    await expect(s.setFrozen(hid, { batchId: b.id, frozen: true })).rejects.toThrow();
  });

  it("undoes purchases, consumption and opening", async () => {
    const p = await c.createProduct(hid, { name: "שמנת" });
    const { movement: buy } = await s.purchaseStock(hid, { productId: p.id, quantity: 2 });
    const qty = async () => (await s.getInventory(hid)).find((i) => i.id === p.id)!.quantity;
    const { movement: used } = await s.consumeStock(hid, { productId: p.id, all: true });
    expect(await qty()).toBe(0);
    await s.undoMovement(hid, used.id);
    expect(await qty()).toBe(2);
    await s.undoMovement(hid, buy.id);
    expect(await qty()).toBe(0);
    await expect(s.undoMovement(hid, buy.id)).rejects.toThrow();

    const { movement: buy2 } = await s.purchaseStock(hid, { productId: p.id, quantity: 2 });
    const [b] = await s.listBatches(hid, p.id);
    const { movement: open } = await s.openBatch(hid, b.id);
    expect(await s.listBatches(hid, p.id)).toHaveLength(2);
    await expect(s.undoMovement(hid, buy2.id)).rejects.toThrow(); // later change exists
    await s.undoMovement(hid, open.id);
    const after = await s.listBatches(hid, p.id);
    expect(after).toHaveLength(1);
    expect(after[0].quantity).toBe(2);
    expect(after[0].openedAt).toBeNull();
  });

  it("records last and average prices", async () => {
    const p = await c.createProduct(hid, { name: "קפה" });
    await c.recordPrice(hid, { productId: p.id, price: 20, quantity: 1 });
    await c.recordPrice(hid, { productId: p.id, price: 60, quantity: 2 });
    const sum = (await c.getPriceSummaries(hid, [p.id])).get(p.id)!;
    expect(sum.lastPrice).toBe(30);
    expect(sum.averagePrice).toBe(25);
  });

  it("keeps households isolated", async () => {
    const p = await c.createProduct(hid, { name: "סודי" });
    await s.purchaseStock(hid, { productId: p.id, quantity: 1 });
    expect(await c.getProduct(otherHid, p.id)).toBeNull();
    await expect(s.purchaseStock(otherHid, { productId: p.id, quantity: 1 })).rejects.toThrow();
    await expect(c.updateProduct(otherHid, p.id, { name: "נפרץ" })).rejects.toThrow();
    const [b] = await s.listBatches(hid, p.id);
    await expect(s.openBatch(otherHid, b.id)).rejects.toThrow();
    const [m] = await s.listMovements(hid, { productId: p.id });
    await expect(s.undoMovement(otherHid, m.id)).rejects.toThrow();
    expect((await s.getInventory(otherHid)).some((i) => i.id === p.id)).toBe(false);
    const fridgeOther = await loc("מקרר", otherHid);
    await expect(c.createProduct(otherHid, { name: "זר", defaultLocationId: (await loc("מקרר")).id })).rejects.toThrow();
    expect(fridgeOther.householdId).toBe(otherHid);
  });
});
