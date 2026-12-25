// Notification center (SHL-134): alerts are computed from the household data
// (expired / expiring batches, low stock, due chores, tasks and batteries), and each
// user can act on them: "זרקתי", "עדיין טוב", dismiss, add to the shopping list.
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { alertStates, batteries, chores, notificationSettings, products, tasks, userPreferences } from "@/db/schema";
import { getInventory, listBatches } from "./stock";

import { addDays, dayKey, daysUntil, expiryLabel, formatShortDate } from "./dates";


export type AlertKind = "expired" | "expiring" | "low_stock" | "chore" | "task" | "battery";

export interface Alert {
  key: string;
  kind: AlertKind;
  title: string;
  sub: string;
  emoji: string;
  tone: "danger" | "warn" | "accent" | "info";
  chip: string;
  productId: string | null;
  batchId: string | null;
  quantity: number | null;
  href: string | null;
  hidden: boolean;
}

export interface NotificationSettings {
  pushEnabled: boolean;
  expiryAlerts: boolean;
  lowStockAlerts: boolean;
  householdAlerts: boolean;
  weeklyShopping: boolean;
  weeklyShoppingDay: number;
  monthlyStock: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  pushEnabled: false,
  expiryAlerts: true,
  lowStockAlerts: true,
  householdAlerts: true,
  weeklyShopping: true,
  weeklyShoppingDay: 4,
  monthlyStock: true,
};

export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const [row] = await getDb().select().from(notificationSettings).where(eq(notificationSettings.userId, userId)).limit(1);
  if (!row) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  return {
    pushEnabled: row.pushEnabled,
    expiryAlerts: row.expiryAlerts,
    lowStockAlerts: row.lowStockAlerts,
    householdAlerts: row.householdAlerts,
    weeklyShopping: row.weeklyShopping,
    weeklyShoppingDay: row.weeklyShoppingDay,
    monthlyStock: row.monthlyStock,
  };
}

export async function saveNotificationSettings(userId: string, input: Partial<NotificationSettings>) {
  const current = await getNotificationSettings(userId);
  const next = { ...current, ...input };
  next.weeklyShoppingDay = Math.min(6, Math.max(0, Math.round(next.weeklyShoppingDay)));
  await getDb()
    .insert(notificationSettings)
    .values({ userId, ...next })
    .onConflictDoUpdate({ target: notificationSettings.userId, set: { ...next, updatedAt: new Date() } });
  return next;
}

async function alertDaysFor(userId: string) {
  const [p] = await getDb().select({ d: userPreferences.expiryAlertDays }).from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return p?.d ?? 7;
}

/** All current alerts for a household, from the point of view of one user (hidden state is per user). */
export async function computeAlerts(householdId: string, userId: string, opts: { includeHidden?: boolean; now?: Date } = {}): Promise<Alert[]> {
  const db = getDb();
  const now = opts.now ?? new Date();
  const [settings, alertDays, batches, states] = await Promise.all([
    getNotificationSettings(userId),
    alertDaysFor(userId),
    listBatches(householdId),
    db.select().from(alertStates).where(and(eq(alertStates.householdId, householdId), eq(alertStates.userId, userId))),
  ]);
  const hiddenKeys = new Set(
    states.filter((s) => s.status === "dismissed" || (s.snoozedUntil && s.snoozedUntil.getTime() > now.getTime())).map((s) => s.alertKey),
  );
  const out: Alert[] = [];

  const productIds = [...new Set(batches.map((b) => b.productId))];
  const prods = productIds.length ? await db.select().from(products).where(inArray(products.id, productIds)) : [];
  const prodById = new Map(prods.map((p) => [p.id, p]));

  if (settings.expiryAlerts) {
    for (const b of batches) {
      if (b.daysLeft === null || b.daysLeft > alertDays) continue;
      const p = prodById.get(b.productId);
      if (!p) continue;
      const expired = b.daysLeft < 0;
      const dateKey = b.effectiveDate ? dayKey(b.effectiveDate) : "";
      out.push({
        key: "expiry:" + b.id + ":" + dateKey,
        kind: expired ? "expired" : "expiring",
        title: p.name + " " + expiryLabel(b.daysLeft, b.expiryKind),
        sub: [b.openedAt ? "פתוח" : null, b.frozen ? "קפוא" : null, b.locationName, b.effectiveDate ? formatShortDate(b.effectiveDate) : null].filter(Boolean).join(" · "),
        emoji: p.emoji || "🥫",
        tone: expired || b.daysLeft <= 2 ? "danger" : "warn",
        chip: expired ? "פג תוקף" : "תפוגה",
        productId: p.id,
        batchId: b.id,
        quantity: b.quantity,
        href: "/products/" + p.id,
        hidden: false,
      });
    }
  }

  if (settings.lowStockAlerts) {
    const inv = await getInventory(householdId);
    for (const i of inv) {
      if (!i.lowStock) continue;
      out.push({
        key: "low:" + i.id,
        kind: "low_stock",
        title: i.name + " מתחת לכמות המינימום",
        sub: "נותרו " + i.quantity + (i.unitName ? " " + i.unitName : "") + " · מינימום " + i.minQuantity,
        emoji: i.emoji || "📦",
        tone: "warn",
        chip: "מלאי נמוך",
        productId: i.id,
        batchId: null,
        quantity: i.quantity,
        href: "/products/" + i.id,
        hidden: false,
      });
    }
  }

  if (settings.householdAlerts) {
    const choreRows = await db.select().from(chores).where(eq(chores.householdId, householdId));
    for (const c of choreRows) {
      if (!c.nextDueAt) continue;
      const d = daysUntil(c.nextDueAt, now);
      if (d > 1) continue;
      const due = dayKey(c.nextDueAt);
      out.push({
        key: "chore:" + c.id + ":" + due,
        kind: "chore",
        title: c.title + (d < 0 ? " · באיחור" : d === 0 ? " · היום" : " · מחר"),
        sub: "מטלה חוזרת" + (c.lastDoneAt ? " · בוצעה לאחרונה " + formatShortDate(c.lastDoneAt) : ""),
        emoji: "🔁",
        tone: d < 0 ? "danger" : "warn",
        chip: "מטלות",
        productId: null,
        batchId: null,
        quantity: null,
        href: "/household",
        hidden: false,
      });
    }
    const taskRows = await db.select().from(tasks).where(and(eq(tasks.householdId, householdId), isNull(tasks.doneAt)));
    for (const t of taskRows) {
      if (!t.dueAt) continue;
      const d = daysUntil(t.dueAt, now);
      if (d > 1) continue;
      out.push({
        key: "task:" + t.id + ":" + dayKey(t.dueAt),
        kind: "task",
        title: t.title + (d < 0 ? " · עבר תאריך היעד" : d === 0 ? " · להיום" : " · למחר"),
        sub: ["משימה", t.category].filter(Boolean).join(" · "),
        emoji: "✅",
        tone: d < 0 ? "danger" : "info",
        chip: "משימות",
        productId: null,
        batchId: null,
        quantity: null,
        href: "/household",
        hidden: false,
      });
    }
    const battRows = await db.select().from(batteries).where(eq(batteries.householdId, householdId));
    for (const b of battRows) {
      if (!b.replacedAt || !b.expectedLifeDays) continue;
      const next = addDays(b.replacedAt, b.expectedLifeDays);
      const d = daysUntil(next, now);
      if (d > 3) continue;
      out.push({
        key: "battery:" + b.id + ":" + dayKey(next),
        kind: "battery",
        title: b.deviceName + " · " + (d < 0 ? "צריך להחליף או לטעון סוללה" : "טעינה או החלפה בקרוב"),
        sub: "נטענה / הוחלפה לאחרונה " + formatShortDate(b.replacedAt),
        emoji: "🔋",
        tone: "accent",
        chip: "סוללות",
        productId: null,
        batchId: null,
        quantity: null,
        href: "/household",
        hidden: false,
      });
    }
  }

  for (const a of out) a.hidden = hiddenKeys.has(a.key);
  const order: Record<AlertKind, number> = { expired: 0, expiring: 1, low_stock: 2, chore: 3, task: 4, battery: 5 };
  out.sort((a, b) => order[a.kind] - order[b.kind] || a.title.localeCompare(b.title, "he"));
  return opts.includeHidden ? out : out.filter((a) => !a.hidden);
}

export async function countActiveAlerts(householdId: string, userId: string) {
  return (await computeAlerts(householdId, userId)).length;
}

export async function setAlertState(householdId: string, userId: string, alertKey: string, status: "dismissed" | "snoozed", snoozeDays = 7) {
  if (!alertKey || alertKey.length > 200) throw new Error("invalid alert key");
  const values = { status, snoozedUntil: status === "snoozed" ? addDays(new Date(), snoozeDays) : null, updatedAt: new Date() };
  await getDb()
    .insert(alertStates)
    .values({ householdId, userId, alertKey, ...values })
    .onConflictDoUpdate({ target: [alertStates.householdId, alertStates.userId, alertStates.alertKey], set: values });
}

export async function clearAlertStates(householdId: string, userId: string) {
  await getDb().delete(alertStates).where(and(eq(alertStates.householdId, householdId), eq(alertStates.userId, userId)));
}
