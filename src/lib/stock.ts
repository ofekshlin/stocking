// Food stock services (milestone 5, SHL-101..SHL-109): batches, purchase/consume,
// opening, moving, counting, freezing/thawing, and a movement log with undo.
// All reads and writes are scoped to the active household.
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  categories,
  locations,
  parentProducts,
  products,
  stockBatches,
  stockMovements,
  stores,
  units,
  user,
} from "@/db/schema";
import { requireProduct, recordPrice } from "./catalog";
import { addDays, dayKey, daysUntil } from "./dates";

export class StockError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "invalid" | "insufficient" | "not_allowed" = "invalid",
  ) {
    super(message);
  }
}

type Batch = typeof stockBatches.$inferSelect;
type MovementType = (typeof stockMovements.$inferSelect)["type"];

const EPS = 1e-9;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function positive(n: number, label = "הכמות"): number {
  if (!Number.isFinite(n) || n <= 0) throw new StockError(label + " חייבת להיות גדולה מאפס", "invalid");
  return round3(n);
}

// ---------- Snapshots for undo ----------

interface BatchSnap {
  id: string;
  householdId: string;
  productId: string;
  locationId: string | null;
  quantity: number;
  bestBefore: number | null;
  openedAt: number | null;
  frozen: boolean;
  frozenAt: number | null;
  thawedAt: number | null;
  expiryKind: "best_before" | "expires";
  purchasedAt: number | null;
  price: number | null;
  storeId: string | null;
}

interface MovementPayload {
  /** Batch state before the action; null means the batch did not exist. */
  before: (BatchSnap | null)[];
  /** Batch ids created or changed by the action (used to detect later changes). */
  touched: string[];
}

function snap(b: Batch): BatchSnap {
  return {
    id: b.id,
    householdId: b.householdId,
    productId: b.productId,
    locationId: b.locationId,
    quantity: b.quantity,
    bestBefore: b.bestBefore?.getTime() ?? null,
    openedAt: b.openedAt?.getTime() ?? null,
    frozen: b.frozen,
    frozenAt: b.frozenAt?.getTime() ?? null,
    thawedAt: b.thawedAt?.getTime() ?? null,
    expiryKind: b.expiryKind,
    purchasedAt: b.purchasedAt?.getTime() ?? null,
    price: b.price,
    storeId: b.storeId,
  };
}

const d = (ms: number | null) => (ms === null ? null : new Date(ms));

async function getBatch(householdId: string, batchId: string): Promise<Batch> {
  const [b] = await getDb()
    .select()
    .from(stockBatches)
    .where(and(eq(stockBatches.id, batchId), eq(stockBatches.householdId, householdId)))
    .limit(1);
  if (!b) throw new StockError("החבילה לא נמצאה", "not_found");
  return b;
}

async function batchesOf(householdId: string, productId: string): Promise<Batch[]> {
  return getDb()
    .select()
    .from(stockBatches)
    .where(and(eq(stockBatches.householdId, householdId), eq(stockBatches.productId, productId), sql`${stockBatches.quantity} > 0`));
}

async function assertLocation(householdId: string, locationId: string | null | undefined) {
  if (!locationId) return null;
  const [l] = await getDb().select().from(locations).where(and(eq(locations.id, locationId), eq(locations.householdId, householdId))).limit(1);
  if (!l) throw new StockError("המיקום לא נמצא", "not_found");
  return l;
}

async function logMovement(input: {
  householdId: string;
  productId: string;
  batchId?: string | null;
  type: MovementType;
  quantityDelta: number;
  userId?: string | null;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  note?: string | null;
  payload: MovementPayload;
  reversesMovementId?: string | null;
}) {
  const [row] = await getDb()
    .insert(stockMovements)
    .values({
      householdId: input.householdId,
      productId: input.productId,
      batchId: input.batchId ?? null,
      type: input.type,
      quantityDelta: round3(input.quantityDelta),
      userId: input.userId ?? null,
      fromLocationId: input.fromLocationId ?? null,
      toLocationId: input.toLocationId ?? null,
      note: input.note ?? null,
      payload: input.payload,
      reversesMovementId: input.reversesMovementId ?? null,
    })
    .returning();
  return row;
}

// ---------- Expiry ----------

export interface EffectiveExpiry {
  date: Date | null;
  /** Why this date applies. */
  reason: "printed" | "opened" | "frozen" | "thawed" | null;
}

type ProductExpiryInfo = { daysAfterOpening: number | null; daysAfterFreezing: number | null; daysAfterThawing: number | null };

/** The earliest applicable date: printed date, opened + days after opening, frozen/thawed limits. */
export function effectiveExpiry(batch: Pick<Batch, "bestBefore" | "openedAt" | "frozen" | "frozenAt" | "thawedAt">, product: ProductExpiryInfo): EffectiveExpiry {
  const candidates: { date: Date; reason: EffectiveExpiry["reason"] }[] = [];
  if (batch.bestBefore) candidates.push({ date: batch.bestBefore, reason: "printed" });
  if (batch.openedAt && product.daysAfterOpening) candidates.push({ date: addDays(batch.openedAt, product.daysAfterOpening), reason: "opened" });
  if (batch.frozen && batch.frozenAt && product.daysAfterFreezing) candidates.push({ date: addDays(batch.frozenAt, product.daysAfterFreezing), reason: "frozen" });
  if (!batch.frozen && batch.thawedAt && product.daysAfterThawing) candidates.push({ date: addDays(batch.thawedAt, product.daysAfterThawing), reason: "thawed" });
  if (!candidates.length) return { date: null, reason: null };
  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  return candidates[0];
}

/** FEFO order: opened first, then earliest effective expiry, then oldest purchase. */
function fefo(list: Batch[], product: ProductExpiryInfo): Batch[] {
  return [...list].sort((a, b) => {
    const ao = a.openedAt ? 0 : 1;
    const bo = b.openedAt ? 0 : 1;
    if (ao !== bo) return ao - bo;
    const ae = effectiveExpiry(a, product).date?.getTime() ?? Number.POSITIVE_INFINITY;
    const be = effectiveExpiry(b, product).date?.getTime() ?? Number.POSITIVE_INFINITY;
    if (ae !== be) return ae - be;
    return (a.purchasedAt?.getTime() ?? a.createdAt.getTime()) - (b.purchasedAt?.getTime() ?? b.createdAt.getTime());
  });
}

// ---------- Purchase (SHL-102, SHL-104, SHL-106) ----------

export interface PurchaseInput {
  productId: string;
  quantity: number;
  locationId?: string | null;
  bestBefore?: Date | null;
  purchasedAt?: Date | null;
  price?: number | null;
  storeId?: string | null;
  note?: string | null;
  userId?: string | null;
}

export async function purchaseStock(householdId: string, input: PurchaseInput) {
  const db = getDb();
  const product = await requireProduct(householdId, input.productId);
  const quantity = positive(input.quantity);
  const locationId = input.locationId === undefined ? product.defaultLocationId : input.locationId;
  const loc = await assertLocation(householdId, locationId);
  if (input.storeId) {
    const [s] = await db.select({ id: stores.id }).from(stores).where(and(eq(stores.id, input.storeId), eq(stores.householdId, householdId))).limit(1);
    if (!s) throw new StockError("החנות לא נמצאה", "not_found");
  }
  const purchasedAt = input.purchasedAt ?? new Date();
  let bestBefore = input.bestBefore ?? null;
  if (!bestBefore) {
    let shelf = product.defaultShelfLifeDays;
    if (shelf === null && product.categoryId) {
      const [c] = await db.select({ days: categories.defaultShelfLifeDays }).from(categories).where(eq(categories.id, product.categoryId)).limit(1);
      shelf = c?.days ?? null;
    }
    if (shelf) bestBefore = addDays(purchasedAt, shelf);
  }
  const storeId = input.storeId === undefined ? product.defaultStoreId : input.storeId;
  const [batch] = await db
    .insert(stockBatches)
    .values({
      householdId,
      productId: product.id,
      locationId: locationId ?? null,
      quantity,
      bestBefore,
      expiryKind: product.expiryKind,
      purchasedAt,
      price: input.price ?? null,
      storeId: storeId ?? null,
      frozen: Boolean(loc?.isFreezer),
      frozenAt: loc?.isFreezer ? purchasedAt : null,
    })
    .returning();
  if (input.price !== null && input.price !== undefined) {
    await recordPrice(householdId, { productId: product.id, storeId: storeId ?? null, price: input.price * quantity, quantity, purchasedAt });
  }
  const movement = await logMovement({
    householdId,
    productId: product.id,
    batchId: batch.id,
    type: "purchase",
    quantityDelta: quantity,
    userId: input.userId,
    toLocationId: batch.locationId,
    note: input.note,
    payload: { before: [null], touched: [batch.id] },
  });
  return { batch, movement };
}

// ---------- Consume / discard (SHL-102) ----------

export interface ConsumeInput {
  productId: string;
  /** Amount to remove; ignored when all = true. */
  quantity?: number;
  /** Remove everything ("נגמר"). */
  all?: boolean;
  batchId?: string | null;
  locationId?: string | null;
  discard?: boolean;
  note?: string | null;
  userId?: string | null;
}

export async function consumeStock(householdId: string, input: ConsumeInput) {
  const db = getDb();
  const product = await requireProduct(householdId, input.productId);
  let list = await batchesOf(householdId, product.id);
  if (input.batchId) list = list.filter((b) => b.id === input.batchId);
  if (input.locationId) list = list.filter((b) => b.locationId === input.locationId);
  const available = list.reduce((s, b) => s + b.quantity, 0);
  if (available <= EPS) throw new StockError("אין מלאי של המוצר הזה", "insufficient");
  const quantity = input.all ? available : positive(input.quantity ?? 1);
  if (quantity > available + EPS) throw new StockError("אין מספיק מלאי (יש " + round3(available) + ")", "insufficient");

  const before: BatchSnap[] = [];
  const touched: string[] = [];
  let remaining = quantity;
  let firstBatch: string | null = null;
  for (const b of fefo(list, product)) {
    if (remaining <= EPS) break;
    const take = Math.min(b.quantity, remaining);
    before.push(snap(b));
    touched.push(b.id);
    firstBatch ??= b.id;
    await db.update(stockBatches).set({ quantity: round3(b.quantity - take) }).where(eq(stockBatches.id, b.id));
    remaining -= take;
  }
  const movement = await logMovement({
    householdId,
    productId: product.id,
    batchId: touched.length === 1 ? firstBatch : null,
    type: input.discard ? "discard" : "consume",
    quantityDelta: -quantity,
    userId: input.userId,
    note: input.note,
    payload: { before, touched },
  });
  return { movement, removed: quantity };
}

// ---------- Open (SHL-105) ----------

export async function openBatch(householdId: string, batchId: string, opts: { userId?: string | null; amount?: number } = {}) {
  const db = getDb();
  const batch = await getBatch(householdId, batchId);
  if (batch.openedAt) throw new StockError("החבילה כבר פתוחה", "invalid");
  const product = await requireProduct(householdId, batch.productId);
  const before: (BatchSnap | null)[] = [snap(batch)];
  const touched = [batch.id];
  const amount = opts.amount && opts.amount > 0 ? Math.min(opts.amount, batch.quantity) : Math.min(1, batch.quantity);
  const moveTo = product.openLocationId && product.openLocationId !== batch.locationId ? product.openLocationId : null;
  const now = new Date();
  let openedId = batch.id;

  if (amount < batch.quantity - EPS) {
    // Split: keep the rest closed, open one package.
    await db.update(stockBatches).set({ quantity: round3(batch.quantity - amount) }).where(eq(stockBatches.id, batch.id));
    const [opened] = await db
      .insert(stockBatches)
      .values({
        householdId,
        productId: batch.productId,
        locationId: moveTo ?? batch.locationId,
        quantity: amount,
        bestBefore: batch.bestBefore,
        expiryKind: batch.expiryKind,
        openedAt: now,
        frozen: batch.frozen,
        frozenAt: batch.frozenAt,
        thawedAt: batch.thawedAt,
        purchasedAt: batch.purchasedAt,
        price: batch.price,
        storeId: batch.storeId,
      })
      .returning();
    before.push(null);
    touched.push(opened.id);
    openedId = opened.id;
  } else {
    await db.update(stockBatches).set({ openedAt: now, locationId: moveTo ?? batch.locationId }).where(eq(stockBatches.id, batch.id));
  }
  const movement = await logMovement({
    householdId,
    productId: product.id,
    batchId: openedId,
    type: "open",
    quantityDelta: 0,
    userId: opts.userId,
    fromLocationId: batch.locationId,
    toLocationId: moveTo ?? batch.locationId,
    payload: { before, touched },
  });
  return { movement };
}

// ---------- Move (SHL-107) ----------

export async function moveBatch(
  householdId: string,
  input: { batchId: string; toLocationId: string; quantity?: number | null; userId?: string | null },
) {
  const db = getDb();
  const batch = await getBatch(householdId, input.batchId);
  const target = await assertLocation(householdId, input.toLocationId);
  if (!target) throw new StockError("בחרו מיקום יעד", "invalid");
  if (batch.locationId === target.id) throw new StockError("החבילה כבר נמצאת במיקום הזה", "invalid");
  const quantity = input.quantity ? Math.min(positive(input.quantity), batch.quantity) : batch.quantity;
  const before: (BatchSnap | null)[] = [snap(batch)];
  const touched = [batch.id];
  const freezeChange = target.isFreezer && !batch.frozen ? { frozen: true, frozenAt: new Date(), thawedAt: null } : {};

  if (quantity < batch.quantity - EPS) {
    await db.update(stockBatches).set({ quantity: round3(batch.quantity - quantity) }).where(eq(stockBatches.id, batch.id));
    const [moved] = await db
      .insert(stockBatches)
      .values({
        householdId,
        productId: batch.productId,
        locationId: target.id,
        quantity,
        bestBefore: batch.bestBefore,
        expiryKind: batch.expiryKind,
        openedAt: batch.openedAt,
        frozen: batch.frozen,
        frozenAt: batch.frozenAt,
        thawedAt: batch.thawedAt,
        purchasedAt: batch.purchasedAt,
        price: batch.price,
        storeId: batch.storeId,
        ...freezeChange,
      })
      .returning();
    before.push(null);
    touched.push(moved.id);
  } else {
    await db.update(stockBatches).set({ locationId: target.id, ...freezeChange }).where(eq(stockBatches.id, batch.id));
  }
  const movement = await logMovement({
    householdId,
    productId: batch.productId,
    batchId: batch.id,
    type: "move",
    quantityDelta: 0,
    userId: input.userId,
    fromLocationId: batch.locationId,
    toLocationId: target.id,
    note: round3(quantity) !== round3(batch.quantity) ? "הועברו " + round3(quantity) : null,
    payload: { before, touched },
  });
  return { movement };
}

// ---------- Freeze / thaw (SHL-109) ----------

export async function setFrozen(
  householdId: string,
  input: { batchId: string; frozen: boolean; toLocationId?: string | null; userId?: string | null },
) {
  const db = getDb();
  const batch = await getBatch(householdId, input.batchId);
  const product = await requireProduct(householdId, batch.productId);
  if (input.frozen && product.doNotFreeze) throw new StockError("המוצר מסומן כלא מתאים להקפאה", "not_allowed");
  if (batch.frozen === input.frozen) throw new StockError(input.frozen ? "החבילה כבר קפואה" : "החבילה לא קפואה", "invalid");
  let locationId = batch.locationId;
  if (input.toLocationId) {
    await assertLocation(householdId, input.toLocationId);
    locationId = input.toLocationId;
  } else if (input.frozen) {
    const [freezer] = await db.select().from(locations).where(and(eq(locations.householdId, householdId), eq(locations.isFreezer, true))).orderBy(asc(locations.sortOrder)).limit(1);
    if (freezer) locationId = freezer.id;
  } else if (product.defaultLocationId) {
    locationId = product.defaultLocationId;
  }
  const now = new Date();
  await db
    .update(stockBatches)
    .set(input.frozen ? { frozen: true, frozenAt: now, thawedAt: null, locationId } : { frozen: false, thawedAt: now, locationId })
    .where(eq(stockBatches.id, batch.id));
  const movement = await logMovement({
    householdId,
    productId: product.id,
    batchId: batch.id,
    type: input.frozen ? "freeze" : "unfreeze",
    quantityDelta: 0,
    userId: input.userId,
    fromLocationId: batch.locationId,
    toLocationId: locationId,
    payload: { before: [snap(batch)], touched: [batch.id] },
  });
  return { movement };
}

// ---------- Inventory count (SHL-107) ----------

export async function countStock(
  householdId: string,
  input: { productId: string; counted: number; locationId?: string | null; userId?: string | null },
) {
  const db = getDb();
  const product = await requireProduct(householdId, input.productId);
  if (!Number.isFinite(input.counted) || input.counted < 0) throw new StockError("כמות לא תקינה", "invalid");
  let list = await batchesOf(householdId, product.id);
  if (input.locationId) list = list.filter((b) => b.locationId === input.locationId);
  const current = list.reduce((s, b) => s + b.quantity, 0);
  const diff = round3(input.counted - current);
  if (Math.abs(diff) < EPS) return { movement: null, diff: 0 };

  const before: (BatchSnap | null)[] = [];
  const touched: string[] = [];
  if (diff < 0) {
    let remaining = -diff;
    for (const b of fefo(list, product)) {
      if (remaining <= EPS) break;
      const take = Math.min(b.quantity, remaining);
      before.push(snap(b));
      touched.push(b.id);
      await db.update(stockBatches).set({ quantity: round3(b.quantity - take) }).where(eq(stockBatches.id, b.id));
      remaining -= take;
    }
  } else {
    const locationId = input.locationId ?? product.defaultLocationId ?? null;
    const [added] = await db
      .insert(stockBatches)
      .values({ householdId, productId: product.id, locationId, quantity: diff, expiryKind: product.expiryKind, purchasedAt: new Date() })
      .returning();
    before.push(null);
    touched.push(added.id);
  }
  const movement = await logMovement({
    householdId,
    productId: product.id,
    type: "inventory",
    quantityDelta: diff,
    userId: input.userId,
    toLocationId: input.locationId ?? null,
    note: "נספרו " + round3(input.counted) + " (היו " + round3(current) + ")",
    payload: { before, touched },
  });
  return { movement, diff };
}

/** Edits a batch's expiry date / opened state directly (logged as an inventory adjustment). */
export async function updateBatch(
  householdId: string,
  batchId: string,
  input: { bestBefore?: Date | null; quantity?: number; userId?: string | null },
) {
  const db = getDb();
  const batch = await getBatch(householdId, batchId);
  const set: Partial<Batch> = {};
  if (input.bestBefore !== undefined) set.bestBefore = input.bestBefore;
  if (input.quantity !== undefined) {
    if (!Number.isFinite(input.quantity) || input.quantity < 0) throw new StockError("כמות לא תקינה", "invalid");
    set.quantity = round3(input.quantity);
  }
  if (!Object.keys(set).length) return null;
  await db.update(stockBatches).set(set).where(eq(stockBatches.id, batch.id));
  return logMovement({
    householdId,
    productId: batch.productId,
    batchId: batch.id,
    type: "inventory",
    quantityDelta: input.quantity !== undefined ? round3(input.quantity - batch.quantity) : 0,
    userId: input.userId,
    note: input.bestBefore !== undefined ? "עודכן תאריך תפוגה" : "עודכנה כמות",
    payload: { before: [snap(batch)], touched: [batch.id] },
  });
}

// ---------- Undo (SHL-108) ----------

export async function undoMovement(householdId: string, movementId: string, userId?: string | null) {
  const db = getDb();
  const [m] = await db
    .select()
    .from(stockMovements)
    .where(and(eq(stockMovements.id, movementId), eq(stockMovements.householdId, householdId)))
    .limit(1);
  if (!m) throw new StockError("הפעולה לא נמצאה", "not_found");
  if (m.type === "undo") throw new StockError("אי אפשר לבטל פעולת ביטול", "not_allowed");
  if (m.undoneAt) throw new StockError("הפעולה כבר בוטלה", "invalid");
  const payload = m.payload as MovementPayload | null;
  if (!payload) throw new StockError("אין מספיק מידע כדי לבטל את הפעולה", "not_allowed");

  // Refuse if any touched batch changed after this movement.
  if (payload.touched.length) {
    const later = await db
      .select({ id: stockMovements.id, payload: stockMovements.payload, createdAt: stockMovements.createdAt })
      .from(stockMovements)
      .where(and(eq(stockMovements.householdId, householdId), eq(stockMovements.productId, m.productId), sql`${stockMovements.undoneAt} is null`));
    const conflict = later.some((l) => {
      if (l.id === m.id) return false;
      if (l.createdAt.getTime() < m.createdAt.getTime()) return false;
      if (l.createdAt.getTime() === m.createdAt.getTime() && l.id < m.id) return false;
      const p = l.payload as MovementPayload | null;
      return p?.touched.some((t) => payload.touched.includes(t));
    });
    // Same-millisecond ordering is unreliable; also compare insertion via rowid below is overkill, so
    // treat equal timestamps with different ids conservatively as later.
    if (conflict) throw new StockError("אי אפשר לבטל: היו שינויים מאוחרים יותר באותה חבילה. בטלו קודם את הפעולות האחרונות.", "not_allowed");
  }

  const current: (BatchSnap | null)[] = [];
  for (const b of payload.before) {
    if (b === null) continue;
    const [cur] = await db.select().from(stockBatches).where(eq(stockBatches.id, b.id)).limit(1);
    current.push(cur ? snap(cur) : null);
  }
  const createdIds = payload.touched.filter((t) => !payload.before.some((b) => b?.id === t));
  for (const id of createdIds) {
    const [cur] = await db.select().from(stockBatches).where(eq(stockBatches.id, id)).limit(1);
    current.push(cur ? snap(cur) : null);
    await db.delete(stockBatches).where(and(eq(stockBatches.id, id), eq(stockBatches.householdId, householdId)));
  }
  for (const b of payload.before) {
    if (!b) continue;
    const values = {
      householdId: b.householdId,
      productId: b.productId,
      locationId: b.locationId,
      quantity: b.quantity,
      bestBefore: d(b.bestBefore),
      openedAt: d(b.openedAt),
      frozen: b.frozen,
      frozenAt: d(b.frozenAt),
      thawedAt: d(b.thawedAt),
      expiryKind: b.expiryKind,
      purchasedAt: d(b.purchasedAt),
      price: b.price,
      storeId: b.storeId,
    };
    await db.insert(stockBatches).values({ id: b.id, ...values }).onConflictDoUpdate({ target: stockBatches.id, set: values });
  }
  await db.update(stockMovements).set({ undoneAt: new Date() }).where(eq(stockMovements.id, m.id));
  let batchId: string | null = null;
  if (m.batchId) {
    const [exists] = await db.select({ id: stockBatches.id }).from(stockBatches).where(eq(stockBatches.id, m.batchId)).limit(1);
    if (exists) batchId = m.batchId;
  }
  return logMovement({
    householdId,
    productId: m.productId,
    batchId,
    type: "undo",
    quantityDelta: -m.quantityDelta,
    userId,
    note: "ביטול פעולה",
    reversesMovementId: m.id,
    payload: { before: current, touched: [] },
  });
}

// ---------- Reads ----------

export interface BatchView {
  id: string;
  productId: string;
  locationId: string | null;
  locationName: string | null;
  locationEmoji: string | null;
  quantity: number;
  bestBefore: Date | null;
  expiryKind: "best_before" | "expires";
  openedAt: Date | null;
  frozen: boolean;
  frozenAt: Date | null;
  thawedAt: Date | null;
  purchasedAt: Date | null;
  price: number | null;
  storeName: string | null;
  effectiveDate: Date | null;
  effectiveReason: EffectiveExpiry["reason"];
  daysLeft: number | null;
}

export interface InventoryItem {
  id: string;
  name: string;
  emoji: string | null;
  imageUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  parentId: string | null;
  parentName: string | null;
  defaultLocationId: string | null;
  unitName: string | null;
  unitPlural: string | null;
  minQuantity: number | null;
  doNotFreeze: boolean;
  quantity: number;
  locationIds: string[];
  locationNames: string[];
  openedCount: number;
  frozenQuantity: number;
  nextExpiry: Date | null;
  nextExpiryKind: "best_before" | "expires";
  daysLeft: number | null;
  expiringSoon: boolean;
  expired: boolean;
  lowStock: boolean;
  batchCount: number;
}

export async function listBatches(householdId: string, productId?: string): Promise<BatchView[]> {
  const db = getDb();
  const rows = await db
    .select({ b: stockBatches, locationName: locations.name, locationEmoji: locations.emoji, storeName: stores.name, p: products })
    .from(stockBatches)
    .innerJoin(products, eq(products.id, stockBatches.productId))
    .leftJoin(locations, eq(locations.id, stockBatches.locationId))
    .leftJoin(stores, eq(stores.id, stockBatches.storeId))
    .where(and(eq(stockBatches.householdId, householdId), sql`${stockBatches.quantity} > 0`, productId ? eq(stockBatches.productId, productId) : undefined));
  const now = new Date();
  return rows
    .map(({ b, locationName, locationEmoji, storeName, p }) => {
      const eff = effectiveExpiry(b, p);
      return {
        id: b.id,
        productId: b.productId,
        locationId: b.locationId,
        locationName,
        locationEmoji,
        quantity: b.quantity,
        bestBefore: b.bestBefore,
        expiryKind: b.expiryKind,
        openedAt: b.openedAt,
        frozen: b.frozen,
        frozenAt: b.frozenAt,
        thawedAt: b.thawedAt,
        purchasedAt: b.purchasedAt,
        price: b.price,
        storeName,
        effectiveDate: eff.date,
        effectiveReason: eff.reason,
        daysLeft: eff.date ? daysUntil(eff.date, now) : null,
      };
    })
    .sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9));
}

/** Inventory overview data (SHL-101): one row per catalog product with totals and status. */
export async function getInventory(householdId: string, opts: { alertDays?: number } = {}): Promise<InventoryItem[]> {
  const alertDays = opts.alertDays ?? 7;
  const db = getDb();
  const rows = await db
    .select({ p: products, categoryName: categories.name, unitName: units.name, unitPlural: units.pluralName, parentName: parentProducts.name })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(units, eq(units.id, products.unitId))
    .leftJoin(parentProducts, eq(parentProducts.id, products.parentProductId))
    .where(eq(products.householdId, householdId))
    .orderBy(asc(products.name));
  const batches = await listBatches(householdId);
  const byProduct = new Map<string, BatchView[]>();
  for (const b of batches) {
    const arr = byProduct.get(b.productId) ?? [];
    arr.push(b);
    byProduct.set(b.productId, arr);
  }
  return rows.map(({ p, categoryName, unitName, unitPlural, parentName }) => {
    const bs = byProduct.get(p.id) ?? [];
    const quantity = round3(bs.reduce((s, b) => s + b.quantity, 0));
    const withDate = bs.filter((b) => b.daysLeft !== null);
    const next = withDate.length ? withDate.reduce((a, b) => ((a.daysLeft ?? 0) <= (b.daysLeft ?? 0) ? a : b)) : null;
    const locationIds = [...new Set(bs.map((b) => b.locationId).filter((x): x is string => Boolean(x)))];
    if (!locationIds.length && p.defaultLocationId) locationIds.push(p.defaultLocationId);
    const locationNames = [...new Set(bs.map((b) => b.locationName).filter((x): x is string => Boolean(x)))];
    return {
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      imageUrl: p.imageUrl,
      categoryId: p.categoryId,
      categoryName,
      parentId: p.parentProductId,
      parentName,
      defaultLocationId: p.defaultLocationId,
      unitName,
      unitPlural,
      minQuantity: p.minQuantity,
      doNotFreeze: p.doNotFreeze,
      quantity,
      locationIds,
      locationNames,
      openedCount: bs.filter((b) => b.openedAt).length,
      frozenQuantity: round3(bs.filter((b) => b.frozen).reduce((s, b) => s + b.quantity, 0)),
      nextExpiry: next?.effectiveDate ?? null,
      nextExpiryKind: next?.expiryKind ?? p.expiryKind,
      daysLeft: next?.daysLeft ?? null,
      expiringSoon: next?.daysLeft !== null && next?.daysLeft !== undefined && next.daysLeft <= alertDays && next.daysLeft >= 0,
      expired: next?.daysLeft !== null && next?.daysLeft !== undefined && next.daysLeft < 0,
      lowStock: p.minQuantity !== null && p.minQuantity > 0 && quantity < p.minQuantity,
      batchCount: bs.length,
    };
  });
}

export interface MovementView {
  id: string;
  productId: string;
  productName: string;
  productEmoji: string | null;
  unitName: string | null;
  unitPlural: string | null;
  type: MovementType;
  quantityDelta: number;
  note: string | null;
  userName: string | null;
  fromLocation: string | null;
  toLocation: string | null;
  undoneAt: Date | null;
  createdAt: Date;
  canUndo: boolean;
}

export async function listMovements(householdId: string, opts: { productId?: string; limit?: number } = {}): Promise<MovementView[]> {
  const db = getDb();
  const fromLoc = sql<string | null>`(select name from locations where locations.id = ${stockMovements.fromLocationId})`;
  const toLoc = sql<string | null>`(select name from locations where locations.id = ${stockMovements.toLocationId})`;
  const rows = await db
    .select({
      m: stockMovements,
      productName: products.name,
      productEmoji: products.emoji,
      unitName: units.name,
      unitPlural: units.pluralName,
      userName: user.name,
      nickname: sql<string | null>`(select nickname from household_members where household_members.user_id = ${stockMovements.userId} and household_members.household_id = ${householdId})`,
      fromLocation: fromLoc,
      toLocation: toLoc,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .leftJoin(units, eq(units.id, products.unitId))
    .leftJoin(user, eq(user.id, stockMovements.userId))
    .where(and(eq(stockMovements.householdId, householdId), opts.productId ? eq(stockMovements.productId, opts.productId) : undefined))
    .orderBy(desc(stockMovements.createdAt), desc(sql`${stockMovements}.rowid`))
    .limit(opts.limit ?? 100);
  return rows.map((r) => ({
    id: r.m.id,
    productId: r.m.productId,
    productName: r.productName,
    productEmoji: r.productEmoji,
    unitName: r.unitName,
    unitPlural: r.unitPlural,
    type: r.m.type,
    quantityDelta: r.m.quantityDelta,
    note: r.m.note,
    userName: r.nickname ?? r.userName,
    fromLocation: r.fromLocation,
    toLocation: r.toLocation,
    undoneAt: r.m.undoneAt,
    createdAt: r.m.createdAt,
    canUndo: r.m.type !== "undo" && !r.m.undoneAt && Boolean(r.m.payload),
  }));
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  purchase: "קנייה",
  consume: "צריכה",
  open: "פתיחה",
  move: "העברה",
  inventory: "ספירת מלאי",
  freeze: "הקפאה",
  unfreeze: "הפשרה",
  discard: "זריקה",
  undo: "ביטול פעולה",
};

export { dayKey, inArray };
