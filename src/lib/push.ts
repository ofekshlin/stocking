// Web Push to phones (SHL-135). Uses VAPID keys from the environment
// (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT). Without keys, push is disabled
// and the notification center still works.
import * as webpush from "web-push";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { notificationSettings, pushSubscriptions, reminderLog } from "@/db/schema";
import { computeAlerts, getNotificationSettings } from "./alerts";
import { dayKey } from "./dates";
import { getActiveHousehold } from "./households";

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function configure() {
  if (configured || !pushConfigured()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  configured = true;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export async function savePushSubscription(userId: string, sub: PushSubscriptionInput) {
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth || !/^https:\/\//.test(sub.endpoint)) throw new Error("invalid subscription");
  await getDb()
    .insert(pushSubscriptions)
    .values({ endpoint: sub.endpoint, userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

export async function removePushSubscription(userId: string, endpoint: string) {
  await getDb().delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, userId)));
}

export async function countPushSubscriptions(userId: string) {
  const rows = await getDb().select({ e: pushSubscriptions.endpoint }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  return rows.length;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/** Sends a payload to all devices of the given users. Expired subscriptions are removed. */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<{ sent: number; failed: number }> {
  if (!pushConfigured() || !userIds.length) return { sent: 0, failed: 0 };
  configure();
  const subs = await getDb().select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds));
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 12 });
      sent++;
    } catch (err) {
      failed++;
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await getDb().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, s.endpoint));
      else console.error("[stocking] push failed", status ?? "");
    }
  }
  return { sent, failed };
}

/** Weekday (0 = Sunday) of a YYYY-MM-DD key. */
function weekdayOf(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

async function alreadySent(userId: string, kind: string, day: string) {
  const [row] = await getDb().select().from(reminderLog).where(and(eq(reminderLog.userId, userId), eq(reminderLog.kind, kind), eq(reminderLog.dayKey, day))).limit(1);
  return Boolean(row);
}

async function markSent(userId: string, kind: string, day: string) {
  await getDb().insert(reminderLog).values({ userId, kind, dayKey: day }).onConflictDoNothing();
}

/**
 * Sends due reminders to every user who enabled push:
 * daily summary of expiry / low stock / household alerts, weekly shopping planning
 * (on the chosen weekday) and a monthly stock refresh (on the 1st).
 * Safe to run more than once a day: each reminder is sent at most once per user per day.
 */
export async function dispatchReminders(now: Date = new Date()) {
  const db = getDb();
  const today = dayKey(now);
  const users = await db.select({ userId: notificationSettings.userId }).from(notificationSettings).where(eq(notificationSettings.pushEnabled, true));
  const summary = { users: users.length, sent: 0, skipped: 0 };
  for (const { userId } of users) {
    const household = await getActiveHousehold(userId);
    if (!household) continue;
    const settings = await getNotificationSettings(userId);
    const messages: { kind: string; payload: PushPayload }[] = [];

    if (!(await alreadySent(userId, "daily", today))) {
      const alerts = await computeAlerts(household.id, userId, { now });
      if (alerts.length) {
        const expired = alerts.filter((a) => a.kind === "expired").length;
        const expiring = alerts.filter((a) => a.kind === "expiring").length;
        const low = alerts.filter((a) => a.kind === "low_stock").length;
        const parts = [
          expired ? expired + " פגי תוקף" : null,
          expiring ? expiring + " עומדים לפוג" : null,
          low ? low + " במלאי נמוך" : null,
        ].filter(Boolean);
        const rest = alerts.length - expired - expiring - low;
        if (rest) parts.push(rest + " מטלות, משימות או סוללות");
        messages.push({ kind: "daily", payload: { title: "Stocking · " + alerts.length + " התראות בבית", body: parts.join(" · "), url: "/notifications", tag: "daily" } });
      }
    }
    if (settings.weeklyShopping && weekdayOf(today) === settings.weeklyShoppingDay && !(await alreadySent(userId, "weekly", today))) {
      messages.push({ kind: "weekly", payload: { title: "תכנון קניות שבועי", body: "זמן לעבור על רשימת הקניות ולהשלים חוסרים מהמלאי.", url: "/shopping", tag: "weekly" } });
    }
    if (settings.monthlyStock && today.slice(8, 10) === "01" && !(await alreadySent(userId, "monthly", today))) {
      messages.push({ kind: "monthly", payload: { title: "רענון מלאי חודשי", body: "כדאי לעבור על המלאי ולעדכן כמויות ותאריכים.", url: "/stock/count", tag: "monthly" } });
    }
    for (const m of messages) {
      const r = await sendPushToUsers([userId], m.payload);
      summary.sent += r.sent;
      await markSent(userId, m.kind, today);
    }
    if (!messages.length) summary.skipped++;
  }
  return summary;
}

