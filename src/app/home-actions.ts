"use server";

import { revalidatePath } from "next/cache";
import { requireLiveViewer } from "@/lib/viewer";
import * as home from "@/lib/home-management";

export interface HomeActionResult {
  ok: boolean;
  message: string;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
function num(fd: FormData, k: string): number | null {
  const v = str(fd, k).replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function run(fn: (householdId: string, userId: string) => Promise<string>): Promise<HomeActionResult> {
  const v = await requireLiveViewer();
  try {
    const message = await fn(v.household.id, v.userId);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    if (err instanceof home.HomeError) return { ok: false, message: err.message };
    console.error("[stocking] household action failed", err);
    return { ok: false, message: "משהו השתבש, נסו שוב" };
  }
}

export async function saveEquipmentAction(fd: FormData) {
  return run(async (h) => {
    await home.saveEquipment(h, {
      name: str(fd, "name"),
      locationId: opt(fd, "locationId"),
      manualUrl: opt(fd, "manualUrl"),
      warrantyUntil: opt(fd, "warrantyUntil"),
      notes: opt(fd, "notes"),
      instructions: opt(fd, "instructions"),
      emoji: opt(fd, "emoji"),
    }, opt(fd, "id"));
    return "הציוד נשמר";
  });
}
export async function deleteEquipmentAction(fd: FormData) {
  return run(async (h) => { await home.deleteEquipment(h, str(fd, "id")); return "הציוד נמחק"; });
}

export async function saveChoreAction(fd: FormData) {
  return run(async (h) => {
    await home.saveChore(h, { title: str(fd, "title"), intervalDays: num(fd, "intervalDays"), nextDue: opt(fd, "nextDue"), assignedTo: opt(fd, "assignedTo") }, opt(fd, "id"));
    return "המטלה נשמרה";
  });
}
export async function completeChoreAction(fd: FormData) {
  return run(async (h) => { await home.completeChore(h, str(fd, "id")); return "המטלה סומנה כבוצעה"; });
}
export async function deleteChoreAction(fd: FormData) {
  return run(async (h) => { await home.deleteChore(h, str(fd, "id")); return "המטלה נמחקה"; });
}

export async function saveTaskAction(fd: FormData) {
  return run(async (h) => {
    await home.saveTask(h, { title: str(fd, "title"), category: opt(fd, "category"), due: opt(fd, "due"), assignedTo: opt(fd, "assignedTo") }, opt(fd, "id"));
    return "המשימה נשמרה";
  });
}
export async function toggleTaskAction(fd: FormData) {
  return run(async (h) => { await home.toggleTask(h, str(fd, "id"), str(fd, "done") === "1"); return "עודכן"; });
}
export async function deleteTaskAction(fd: FormData) {
  return run(async (h) => { await home.deleteTask(h, str(fd, "id")); return "המשימה נמחקה"; });
}

export async function saveBatteryAction(fd: FormData) {
  return run(async (h) => {
    await home.saveBattery(h, { deviceName: str(fd, "deviceName"), batteryType: opt(fd, "batteryType"), quantity: num(fd, "quantity"), lastCharged: opt(fd, "lastCharged"), expectedLifeDays: num(fd, "expectedLifeDays") }, opt(fd, "id"));
    return "הסוללה נשמרה";
  });
}
export async function chargeBatteryAction(fd: FormData) {
  return run(async (h) => { await home.markBatteryCharged(h, str(fd, "id")); return "נרשמה טעינה / החלפה היום"; });
}
export async function deleteBatteryAction(fd: FormData) {
  return run(async (h) => { await home.deleteBattery(h, str(fd, "id")); return "הרשומה נמחקה"; });
}

export async function saveEventAction(fd: FormData) {
  return run(async (h, u) => { await home.saveCalendarEvent(h, u, { title: str(fd, "title"), date: str(fd, "date"), notes: opt(fd, "notes") }); return "האירוע נוסף ללוח השנה"; });
}
export async function deleteEventAction(fd: FormData) {
  return run(async (h) => { await home.deleteCalendarEvent(h, str(fd, "id").replace(/^e/, "")); return "האירוע נמחק"; });
}

export async function createCustomFieldAction(fd: FormData) {
  return run(async (h) => { await home.createCustomField(h, { entity: str(fd, "entity"), name: str(fd, "name"), fieldType: str(fd, "fieldType") }); return "השדה נוסף"; });
}
export async function deleteCustomFieldAction(fd: FormData) {
  return run(async (h) => { await home.deleteCustomField(h, str(fd, "id")); return "השדה נמחק"; });
}
export async function setCustomValueAction(fd: FormData) {
  return run(async (h) => {
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("field:")) await home.setCustomValue(h, k.slice(6), str(fd, "entityId"), String(v));
    }
    return "השדות נשמרו";
  });
}
export async function createCustomListAction(fd: FormData) {
  return run(async (h) => { await home.createCustomList(h, str(fd, "name"), opt(fd, "description")); return "הרשימה נוצרה"; });
}
export async function deleteCustomListAction(fd: FormData) {
  return run(async (h) => { await home.deleteCustomList(h, str(fd, "id")); return "הרשימה נמחקה"; });
}
export async function addCustomListItemAction(fd: FormData) {
  return run(async (h) => { await home.addCustomListItem(h, str(fd, "listId"), str(fd, "text")); return "נוסף לרשימה"; });
}
export async function toggleCustomListItemAction(fd: FormData) {
  return run(async (h) => { await home.toggleCustomListItem(h, str(fd, "id"), str(fd, "done") === "1"); return "עודכן"; });
}
export async function deleteCustomListItemAction(fd: FormData) {
  return run(async (h) => { await home.deleteCustomListItem(h, str(fd, "id")); return "הפריט הוסר"; });
}
