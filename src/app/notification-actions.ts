"use server";

import { revalidatePath } from "next/cache";
import { requireLiveViewer } from "@/lib/viewer";
import { clearAlertStates, saveNotificationSettings, setAlertState, type NotificationSettings } from "@/lib/alerts";
import { consumeStock, listBatches, StockError } from "@/lib/stock";
import { addProductToList } from "@/lib/shopping";
import { completeChore, markBatteryCharged, toggleTask } from "@/lib/home-management";

export interface NotificationActionResult {
  ok: boolean;
  message: string;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function run(fn: () => Promise<string>): Promise<NotificationActionResult> {
  try {
    const message = await fn();
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    if (err instanceof StockError) return { ok: false, message: err.message };
    console.error("[stocking] notification action failed", err);
    return { ok: false, message: "משהו השתבש, נסו שוב" };
  }
}

/** "זרקתי": discard the batch and close the alert. */
export async function discardAlertAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    const batchId = str(fd, "batchId");
    const batch = (await listBatches(v.household.id)).find((b) => b.id === batchId);
    if (!batch) throw new StockError("החבילה לא נמצאה");
    await consumeStock(v.household.id, { productId: batch.productId, batchId, all: true, discard: true, userId: v.userId });
    return "נזרק ונרשם בדוח הבזבוז";
  });
}

/** "עדיין טוב": snooze the expiry alert for a week. */
export async function stillGoodAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    await setAlertState(v.household.id, v.userId, str(fd, "key"), "snoozed", 7);
    return "מעולה, נזכיר שוב בעוד שבוע אם עדיין רלוונטי";
  });
}

export async function dismissAlertAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    await setAlertState(v.household.id, v.userId, str(fd, "key"), "dismissed");
    return "ההתראה הוסתרה";
  });
}

export async function restoreAlertsAction(): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    await clearAlertStates(v.household.id, v.userId);
    return "ההתראות שהוסתרו חזרו";
  });
}

export async function alertToShoppingAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    const list = await addProductToList(v.household.id, str(fd, "productId"));
    return "נוסף לרשימה ״" + list.name + "״";
  });
}

export async function alertDoneAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    const kind = str(fd, "kind");
    const id = str(fd, "id");
    if (kind === "chore") {
      await completeChore(v.household.id, id);
      return "המטלה סומנה כבוצעה";
    }
    if (kind === "task") {
      await toggleTask(v.household.id, id, true);
      return "המשימה הושלמה";
    }
    if (kind === "battery") {
      await markBatteryCharged(v.household.id, id);
      return "נרשמה טעינה / החלפה";
    }
    return "עודכן";
  });
}

export async function saveNotificationSettingsAction(fd: FormData): Promise<NotificationActionResult> {
  const v = await requireLiveViewer();
  return run(async () => {
    const on = (k: string) => fd.get(k) === "1" || fd.get(k) === "on";
    const input: Partial<NotificationSettings> = {
      expiryAlerts: on("expiryAlerts"),
      lowStockAlerts: on("lowStockAlerts"),
      householdAlerts: on("householdAlerts"),
      weeklyShopping: on("weeklyShopping"),
      monthlyStock: on("monthlyStock"),
    };
    const day = Number(str(fd, "weeklyShoppingDay"));
    if (Number.isInteger(day)) input.weeklyShoppingDay = day;
    await saveNotificationSettings(v.userId, input);
    return "ההעדפות נשמרו";
  });
}
