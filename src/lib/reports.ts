// Reports (SHL-136 waste and savings, SHL-137 statistics and spending).
import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { householdMembers, products, stockBatches, stockMovements, stores, user } from "@/db/schema";
import { getPriceSummaries } from "./catalog";
import { dayKey } from "./dates";
import { getInventory } from "./stock";

export type ReportPeriod = "month" | "3months" | "year" | "all";
export const PERIOD_LABELS: Record<ReportPeriod, string> = { month: "החודש", "3months": "3 חודשים", year: "השנה", all: "כל הזמן" };

export function periodStart(period: ReportPeriod, now = new Date()): Date | null {
  const today = dayKey(now);
  const [y, m] = today.split("-").map(Number);
  if (period === "all") return null;
  if (period === "month") return new Date(Date.UTC(y, m - 1, 1) - 3 * 3_600_000);
  if (period === "3months") return new Date(Date.UTC(y, m - 3, 1) - 3 * 3_600_000);
  return new Date(Date.UTC(y, 0, 1) - 3 * 3_600_000);
}

interface MovementRow {
  id: string;
  productId: string;
  productName: string;
  emoji: string | null;
  type: string;
  quantityDelta: number;
  userId: string | null;
  userName: string | null;
  payload: unknown;
  createdAt: Date;
  batchPrice: number | null;
}

async function movementsIn(householdId: string, since: Date | null): Promise<MovementRow[]> {
  const rows = await getDb()
    .select({
      m: stockMovements,
      productName: products.name,
      emoji: products.emoji,
      userName: user.name,
      batchPrice: stockBatches.price,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .leftJoin(user, eq(user.id, stockMovements.userId))
    .leftJoin(stockBatches, eq(stockBatches.id, stockMovements.batchId))
    .where(and(eq(stockMovements.householdId, householdId), isNull(stockMovements.undoneAt), since ? gte(stockMovements.createdAt, since) : undefined));
  const nicknames = await getDb().select({ userId: householdMembers.userId, nickname: householdMembers.nickname }).from(householdMembers).where(eq(householdMembers.householdId, householdId));
  const nick = new Map(nicknames.map((n) => [n.userId, n.nickname]));
  return rows
    .filter((r) => r.m.type !== "undo")
    .map((r) => ({
      id: r.m.id,
      productId: r.m.productId,
      productName: r.productName,
      emoji: r.emoji,
      type: r.m.type,
      quantityDelta: r.m.quantityDelta,
      userId: r.m.userId,
      userName: (r.m.userId && nick.get(r.m.userId)) || r.userName,
      payload: r.m.payload,
      createdAt: r.m.createdAt,
      batchPrice: r.batchPrice,
    }));
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const monthKey = (d: Date) => dayKey(d).slice(0, 7);
const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("he-IL", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
};

export interface WasteReport {
  consumedQty: number;
  discardedQty: number;
  consumedValue: number;
  discardedValue: number;
  savedValue: number;
  usedRate: number | null;
  discardedItems: { productId: string; name: string; emoji: string | null; quantity: number; value: number; count: number }[];
  leaderboard: { userId: string; name: string; consumed: number; discarded: number; savedValue: number; score: number }[];
  monthly: { key: string; label: string; consumed: number; discarded: number }[];
}

/** Waste and savings (SHL-136). Value is estimated from the batch price, or the product's average price. */
export async function wasteReport(householdId: string, period: ReportPeriod): Promise<WasteReport> {
  const rows = (await movementsIn(householdId, periodStart(period))).filter((r) => r.type === "consume" || r.type === "discard");
  const prices = await getPriceSummaries(householdId, [...new Set(rows.map((r) => r.productId))]);
  const unitPrice = (r: MovementRow) => r.batchPrice ?? prices.get(r.productId)?.averagePrice ?? 0;
  let consumedQty = 0, discardedQty = 0, consumedValue = 0, discardedValue = 0;
  const items = new Map<string, WasteReport["discardedItems"][number]>();
  const people = new Map<string, WasteReport["leaderboard"][number]>();
  const months = new Map<string, { consumed: number; discarded: number }>();
  for (const r of rows) {
    const qty = Math.abs(r.quantityDelta);
    const value = qty * unitPrice(r);
    const mk = monthKey(r.createdAt);
    const mo = months.get(mk) ?? { consumed: 0, discarded: 0 };
    const who = r.userId ?? "unknown";
    const person = people.get(who) ?? { userId: who, name: r.userName ?? "לא ידוע", consumed: 0, discarded: 0, savedValue: 0, score: 0 };
    if (r.type === "consume") {
      consumedQty += qty;
      consumedValue += value;
      mo.consumed += qty;
      person.consumed += 1;
      person.savedValue += value;
    } else {
      discardedQty += qty;
      discardedValue += value;
      mo.discarded += qty;
      person.discarded += 1;
      const it = items.get(r.productId) ?? { productId: r.productId, name: r.productName, emoji: r.emoji, quantity: 0, value: 0, count: 0 };
      it.quantity += qty;
      it.value += value;
      it.count += 1;
      items.set(r.productId, it);
    }
    months.set(mk, mo);
    people.set(who, person);
  }
  const total = consumedQty + discardedQty;
  const leaderboard = [...people.values()].map((p) => ({
    ...p,
    savedValue: round2(p.savedValue),
    score: p.consumed + p.discarded ? Math.round((p.consumed / (p.consumed + p.discarded)) * 100) : 0,
  })).sort((a, b) => b.score - a.score || b.consumed - a.consumed);
  return {
    consumedQty: round2(consumedQty),
    discardedQty: round2(discardedQty),
    consumedValue: round2(consumedValue),
    discardedValue: round2(discardedValue),
    savedValue: round2(consumedValue),
    usedRate: total ? Math.round((consumedQty / total) * 100) : null,
    discardedItems: [...items.values()].map((i) => ({ ...i, quantity: round2(i.quantity), value: round2(i.value) })).sort((a, b) => b.value - a.value || b.quantity - a.quantity),
    leaderboard,
    monthly: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([key, v]) => ({ key, label: monthLabel(key), consumed: round2(v.consumed), discarded: round2(v.discarded) })),
  };
}

export interface SpendingReport {
  totalSpent: number;
  purchases: number;
  stockValue: number;
  stockItems: number;
  byMonth: { key: string; label: string; spent: number }[];
  byStore: { name: string; spent: number; count: number }[];
  byCategory: { name: string; spent: number }[];
  topConsumed: { productId: string; name: string; emoji: string | null; quantity: number; times: number }[];
  topPurchased: { productId: string; name: string; emoji: string | null; quantity: number; spent: number }[];
}

/** Spending, stock value and consumption patterns (SHL-137). */
export async function spendingReport(householdId: string, period: ReportPeriod): Promise<SpendingReport> {
  const db = getDb();
  const since = periodStart(period);
  const all = await movementsIn(householdId, since);
  const purchaseMoves = all.filter((r) => r.type === "purchase");
  // Purchase prices live on batches; look up batches by the movement's batch id (including depleted ones).
  const batchIds = purchaseMoves.length
    ? (await db.select({ id: stockMovements.id, batchId: stockMovements.batchId }).from(stockMovements).where(inArray(stockMovements.id, purchaseMoves.map((p) => p.id))))
    : [];
  const ids = batchIds.map((b) => b.batchId).filter((x): x is string => Boolean(x));
  const batchRows = ids.length
    ? await db.select({ id: stockBatches.id, price: stockBatches.price, storeId: stockBatches.storeId, storeName: stores.name }).from(stockBatches).leftJoin(stores, eq(stores.id, stockBatches.storeId)).where(inArray(stockBatches.id, ids))
    : [];
  const batchByMove = new Map(batchIds.map((b) => [b.id, batchRows.find((x) => x.id === b.batchId)]));
  const prices = await getPriceSummaries(householdId);
  const { categories } = await import("@/db/schema");
  const prodRows = await db.select({ id: products.id, categoryId: products.categoryId, categoryName: categories.name }).from(products).leftJoin(categories, eq(categories.id, products.categoryId)).where(eq(products.householdId, householdId));
  const catOf = new Map(prodRows.map((p) => [p.id, p.categoryName ?? "ללא קטגוריה"]));

  let totalSpent = 0;
  const byMonth = new Map<string, number>();
  const byStore = new Map<string, { spent: number; count: number }>();
  const byCategory = new Map<string, number>();
  const topPurchased = new Map<string, SpendingReport["topPurchased"][number]>();
  for (const p of purchaseMoves) {
    const b = batchByMove.get(p.id);
    const qty = Math.abs(p.quantityDelta);
    const unit = b?.price ?? prices.get(p.productId)?.averagePrice ?? 0;
    const spent = unit * qty;
    totalSpent += spent;
    const mk = monthKey(p.createdAt);
    byMonth.set(mk, (byMonth.get(mk) ?? 0) + spent);
    const store = b?.storeName ?? "ללא חנות";
    const s = byStore.get(store) ?? { spent: 0, count: 0 };
    s.spent += spent;
    s.count += 1;
    byStore.set(store, s);
    const cat = catOf.get(p.productId) ?? "ללא קטגוריה";
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + spent);
    const t = topPurchased.get(p.productId) ?? { productId: p.productId, name: p.productName, emoji: p.emoji, quantity: 0, spent: 0 };
    t.quantity += qty;
    t.spent += spent;
    topPurchased.set(p.productId, t);
  }

  const consumed = new Map<string, SpendingReport["topConsumed"][number]>();
  for (const r of all) {
    if (r.type !== "consume") continue;
    const t = consumed.get(r.productId) ?? { productId: r.productId, name: r.productName, emoji: r.emoji, quantity: 0, times: 0 };
    t.quantity += Math.abs(r.quantityDelta);
    t.times += 1;
    consumed.set(r.productId, t);
  }

  const inv = await getInventory(householdId);
  const inStock = inv.filter((i) => i.quantity > 0);
  const stockValue = inStock.reduce((s, i) => s + i.quantity * (prices.get(i.id)?.averagePrice ?? 0), 0);

  // Fill the last months with zeros so the chart is continuous.
  const months: { key: string; label: string; spent: number }[] = [];
  const now = new Date();
  const count = period === "month" ? 1 : period === "3months" ? 3 : 12;
  if (period === "all" && byMonth.size) {
    for (const [key, v] of [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12)) months.push({ key, label: monthLabel(key), spent: round2(v) });
  } else {
    const [y, m] = dayKey(now).split("-").map(Number);
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - 1 - i, 15));
      const key = d.toISOString().slice(0, 7);
      months.push({ key, label: monthLabel(key), spent: round2(byMonth.get(key) ?? 0) });
    }
  }

  return {
    totalSpent: round2(totalSpent),
    purchases: purchaseMoves.length,
    stockValue: round2(stockValue),
    stockItems: inStock.length,
    byMonth: months,
    byStore: [...byStore.entries()].map(([name, v]) => ({ name, spent: round2(v.spent), count: v.count })).sort((a, b) => b.spent - a.spent),
    byCategory: [...byCategory.entries()].map(([name, spent]) => ({ name, spent: round2(spent) })).sort((a, b) => b.spent - a.spent),
    topConsumed: [...consumed.values()].map((t) => ({ ...t, quantity: round2(t.quantity) })).sort((a, b) => b.times - a.times || b.quantity - a.quantity).slice(0, 8),
    topPurchased: [...topPurchased.values()].map((t) => ({ ...t, quantity: round2(t.quantity), spent: round2(t.spent) })).sort((a, b) => b.spent - a.spent || b.quantity - a.quantity).slice(0, 8),
  };
}
