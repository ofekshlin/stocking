// Household management (milestone 9, SHL-128..SHL-133): equipment, recurring chores,
// tasks, batteries, calendar and custom fields / lists.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  batteries,
  calendarEvents,
  chores,
  customFieldValues,
  customFields,
  customListItems,
  customLists,
  equipment,
  equipmentDetails,
  householdMembers,
  locations,
  stockBatches,
  products,
  tasks,
  user,
} from "@/db/schema";
import { addDays, dayKey, parseDateInput } from "./dates";

export class HomeError extends Error {}

const clean = (s: string | null | undefined, max = 120) => {
  const v = (s ?? "").trim();
  if (v.length > max) throw new HomeError("הטקסט ארוך מדי");
  return v;
};
const required = (s: string | null | undefined, label: string, max = 120) => {
  const v = clean(s, max);
  if (!v) throw new HomeError("חסר " + label);
  return v;
};
const dateOrNull = (s: string | null | undefined) => (s ? parseDateInput(s) : null);

export interface MemberOption {
  userId: string;
  name: string;
}

export async function listMemberOptions(householdId: string): Promise<MemberOption[]> {
  const rows = await getDb()
    .select({ userId: householdMembers.userId, nickname: householdMembers.nickname, name: user.name })
    .from(householdMembers)
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(asc(householdMembers.joinedAt));
  return rows.map((r) => ({ userId: r.userId, name: r.nickname || r.name }));
}

// ---------- Equipment (SHL-128) ----------

export async function listEquipment(householdId: string) {
  const db = getDb();
  const rows = await db
    .select({ e: equipment, d: equipmentDetails, locationName: locations.name })
    .from(equipment)
    .leftJoin(equipmentDetails, eq(equipmentDetails.equipmentId, equipment.id))
    .leftJoin(locations, eq(locations.id, equipment.locationId))
    .where(eq(equipment.householdId, householdId))
    .orderBy(asc(equipment.name));
  return rows.map(({ e, d, locationName }) => ({
    id: e.id,
    name: e.name,
    locationId: e.locationId,
    locationName,
    manualUrl: e.manualUrl,
    warrantyUntil: e.warrantyUntil ? dayKey(e.warrantyUntil) : null,
    notes: e.notes,
    instructions: d?.instructions ?? null,
    emoji: d?.emoji ?? null,
  }));
}

export interface EquipmentInput {
  name: string;
  locationId?: string | null;
  manualUrl?: string | null;
  warrantyUntil?: string | null;
  notes?: string | null;
  instructions?: string | null;
  emoji?: string | null;
}

async function checkLocation(householdId: string, locationId?: string | null) {
  if (!locationId) return null;
  const [l] = await getDb().select({ id: locations.id }).from(locations).where(and(eq(locations.id, locationId), eq(locations.householdId, householdId))).limit(1);
  if (!l) throw new HomeError("המיקום לא נמצא");
  return l.id;
}

export async function saveEquipment(householdId: string, input: EquipmentInput, id?: string | null) {
  const db = getDb();
  const manual = clean(input.manualUrl, 500) || null;
  if (manual && !/^https?:\/\//i.test(manual)) throw new HomeError("קישור להוראות חייב להתחיל ב־http");
  const values = {
    name: required(input.name, "שם הציוד"),
    locationId: await checkLocation(householdId, input.locationId),
    manualUrl: manual,
    warrantyUntil: dateOrNull(input.warrantyUntil),
    notes: clean(input.notes, 1000) || null,
  };
  let equipmentId = id ?? null;
  if (equipmentId) {
    const r = await db.update(equipment).set(values).where(and(eq(equipment.id, equipmentId), eq(equipment.householdId, householdId))).returning();
    if (!r.length) throw new HomeError("הציוד לא נמצא");
  } else {
    const [r] = await db.insert(equipment).values({ householdId, ...values }).returning();
    equipmentId = r.id;
  }
  const d = { equipmentId, instructions: clean(input.instructions, 2000) || null, emoji: clean(input.emoji, 8) || null };
  await db.insert(equipmentDetails).values(d).onConflictDoUpdate({ target: equipmentDetails.equipmentId, set: d });
  return equipmentId;
}

export async function deleteEquipment(householdId: string, id: string) {
  await getDb().delete(equipment).where(and(eq(equipment.id, id), eq(equipment.householdId, householdId)));
}

// ---------- Recurring chores (SHL-129) ----------

export async function listChores(householdId: string) {
  const rows = await getDb().select().from(chores).where(eq(chores.householdId, householdId)).orderBy(asc(chores.nextDueAt));
  const today = dayKey(new Date());
  return rows.map((c) => {
    const next = c.nextDueAt ? dayKey(c.nextDueAt) : null;
    return {
      id: c.id,
      title: c.title,
      intervalDays: c.intervalDays,
      assignedTo: c.assignedTo,
      lastDone: c.lastDoneAt ? dayKey(c.lastDoneAt) : null,
      nextDue: next,
      overdue: Boolean(next && next < today),
      dueToday: next === today,
    };
  });
}

export async function saveChore(householdId: string, input: { title: string; intervalDays?: number | null; nextDue?: string | null; assignedTo?: string | null }, id?: string | null) {
  const db = getDb();
  const interval = input.intervalDays && input.intervalDays > 0 ? Math.round(input.intervalDays) : null;
  const values = {
    title: required(input.title, "שם המטלה"),
    intervalDays: interval,
    nextDueAt: dateOrNull(input.nextDue) ?? (interval ? new Date() : null),
    assignedTo: input.assignedTo || null,
  };
  if (id) {
    const r = await db.update(chores).set(values).where(and(eq(chores.id, id), eq(chores.householdId, householdId))).returning();
    if (!r.length) throw new HomeError("המטלה לא נמצאה");
  } else {
    await db.insert(chores).values({ householdId, ...values });
  }
}

/** Marks a chore done now and schedules the next occurrence after intervalDays. */
export async function completeChore(householdId: string, id: string) {
  const db = getDb();
  const [c] = await db.select().from(chores).where(and(eq(chores.id, id), eq(chores.householdId, householdId))).limit(1);
  if (!c) throw new HomeError("המטלה לא נמצאה");
  const now = new Date();
  await db.update(chores).set({ lastDoneAt: now, nextDueAt: c.intervalDays ? addDays(now, c.intervalDays) : null }).where(eq(chores.id, id));
}

export async function deleteChore(householdId: string, id: string) {
  await getDb().delete(chores).where(and(eq(chores.id, id), eq(chores.householdId, householdId)));
}

// ---------- Tasks (SHL-130) ----------

export async function listTasks(householdId: string) {
  const rows = await getDb().select().from(tasks).where(eq(tasks.householdId, householdId)).orderBy(asc(tasks.doneAt), asc(tasks.dueAt), asc(tasks.createdAt));
  return rows.map((t) => ({
    id: t.id,
    title: t.title,
    category: t.category,
    due: t.dueAt ? dayKey(t.dueAt) : null,
    assignedTo: t.assignedTo,
    done: Boolean(t.doneAt),
  }));
}

export async function saveTask(householdId: string, input: { title: string; category?: string | null; due?: string | null; assignedTo?: string | null }, id?: string | null) {
  const db = getDb();
  const values = { title: required(input.title, "שם המשימה"), category: clean(input.category, 40) || null, dueAt: dateOrNull(input.due), assignedTo: input.assignedTo || null };
  if (id) {
    const r = await db.update(tasks).set(values).where(and(eq(tasks.id, id), eq(tasks.householdId, householdId))).returning();
    if (!r.length) throw new HomeError("המשימה לא נמצאה");
  } else {
    await db.insert(tasks).values({ householdId, ...values });
  }
}

export async function toggleTask(householdId: string, id: string, done: boolean) {
  await getDb().update(tasks).set({ doneAt: done ? new Date() : null }).where(and(eq(tasks.id, id), eq(tasks.householdId, householdId)));
}

export async function deleteTask(householdId: string, id: string) {
  await getDb().delete(tasks).where(and(eq(tasks.id, id), eq(tasks.householdId, householdId)));
}

export async function clearDoneTasks(householdId: string) {
  const db = getDb();
  const done = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.householdId, householdId)));
  const ids = (await db.select({ id: tasks.id, doneAt: tasks.doneAt }).from(tasks).where(eq(tasks.householdId, householdId))).filter((t) => t.doneAt).map((t) => t.id);
  void done;
  if (ids.length) await db.delete(tasks).where(inArray(tasks.id, ids));
}

// ---------- Batteries (SHL-131) ----------

export async function listBatteries(householdId: string) {
  const rows = await getDb().select().from(batteries).where(eq(batteries.householdId, householdId)).orderBy(asc(batteries.deviceName));
  const now = new Date();
  return rows.map((b) => {
    const next = b.replacedAt && b.expectedLifeDays ? addDays(b.replacedAt, b.expectedLifeDays) : null;
    return {
      id: b.id,
      deviceName: b.deviceName,
      batteryType: b.batteryType,
      quantity: b.quantity,
      lastCharged: b.replacedAt ? dayKey(b.replacedAt) : null,
      expectedLifeDays: b.expectedLifeDays,
      nextCharge: next ? dayKey(next) : null,
      due: Boolean(next && next.getTime() <= now.getTime() + 3 * 86_400_000),
    };
  });
}

export async function saveBattery(householdId: string, input: { deviceName: string; batteryType?: string | null; quantity?: number | null; lastCharged?: string | null; expectedLifeDays?: number | null }, id?: string | null) {
  const db = getDb();
  const values = {
    deviceName: required(input.deviceName, "שם המכשיר"),
    batteryType: clean(input.batteryType, 30) || null,
    quantity: input.quantity && input.quantity > 0 ? Math.round(input.quantity) : 1,
    replacedAt: dateOrNull(input.lastCharged),
    expectedLifeDays: input.expectedLifeDays && input.expectedLifeDays > 0 ? Math.round(input.expectedLifeDays) : null,
  };
  if (id) {
    const r = await db.update(batteries).set(values).where(and(eq(batteries.id, id), eq(batteries.householdId, householdId))).returning();
    if (!r.length) throw new HomeError("הרשומה לא נמצאה");
  } else {
    await db.insert(batteries).values({ householdId, ...values, replacedAt: values.replacedAt ?? new Date() });
  }
}

export async function markBatteryCharged(householdId: string, id: string) {
  await getDb().update(batteries).set({ replacedAt: new Date() }).where(and(eq(batteries.id, id), eq(batteries.householdId, householdId)));
}

export async function deleteBattery(householdId: string, id: string) {
  await getDb().delete(batteries).where(and(eq(batteries.id, id), eq(batteries.householdId, householdId)));
}

// ---------- Calendar (SHL-132) ----------

export interface CalendarItem {
  id: string;
  day: string;
  title: string;
  kind: "event" | "expiry" | "chore" | "task" | "battery";
  href: string | null;
}

export async function listCalendarEvents(householdId: string) {
  return getDb().select().from(calendarEvents).where(eq(calendarEvents.householdId, householdId)).orderBy(asc(calendarEvents.startsAt));
}

export async function saveCalendarEvent(householdId: string, userId: string | null, input: { title: string; date: string; notes?: string | null }) {
  const startsAt = dateOrNull(input.date);
  if (!startsAt) throw new HomeError("חסר תאריך");
  await getDb().insert(calendarEvents).values({ householdId, title: required(input.title, "כותרת"), startsAt, notes: clean(input.notes, 500) || null, createdBy: userId });
}

export async function deleteCalendarEvent(householdId: string, id: string) {
  await getDb().delete(calendarEvents).where(and(eq(calendarEvents.id, id), eq(calendarEvents.householdId, householdId)));
}

/** All dated household items: expiries, chores, tasks, battery charges and custom events. */
export async function calendarItems(householdId: string): Promise<CalendarItem[]> {
  const db = getDb();
  const items: CalendarItem[] = [];
  const [events, choreRows, taskRows, batteryRows, batches] = await Promise.all([
    listCalendarEvents(householdId),
    listChores(householdId),
    listTasks(householdId),
    listBatteries(householdId),
    db
      .select({ id: stockBatches.id, bestBefore: stockBatches.bestBefore, name: products.name, productId: products.id, qty: stockBatches.quantity })
      .from(stockBatches)
      .innerJoin(products, eq(products.id, stockBatches.productId))
      .where(eq(stockBatches.householdId, householdId)),
  ]);
  for (const e of events) items.push({ id: "e" + e.id, day: dayKey(e.startsAt), title: e.title, kind: "event", href: null });
  for (const c of choreRows) if (c.nextDue) items.push({ id: "c" + c.id, day: c.nextDue, title: "מטלה: " + c.title, kind: "chore", href: null });
  for (const t of taskRows) if (t.due && !t.done) items.push({ id: "t" + t.id, day: t.due, title: "משימה: " + t.title, kind: "task", href: null });
  for (const b of batteryRows) if (b.nextCharge) items.push({ id: "b" + b.id, day: b.nextCharge, title: "סוללה: " + b.deviceName, kind: "battery", href: null });
  const seen = new Set<string>();
  for (const b of batches) {
    if (!b.bestBefore || b.qty <= 0) continue;
    const day = dayKey(b.bestBefore);
    const key = b.productId + day;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ id: "x" + b.id, day, title: "תוקף: " + b.name, kind: "expiry", href: "/products/" + b.productId });
  }
  return items.sort((a, b) => a.day.localeCompare(b.day));
}

/** Hebrew date string, e.g. "י״ד בטבת תשפ״ז". */
export function hebrewDate(day: string): string {
  const d = parseDateInput(day);
  if (!d) return "";
  return new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(d);
}

export function hebrewMonthLabel(day: string): string {
  const d = parseDateInput(day);
  if (!d) return "";
  return new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { timeZone: "UTC", month: "long", year: "numeric" }).format(d);
}

// ---------- Custom fields and lists (SHL-133) ----------

export const CUSTOM_ENTITIES = ["product", "equipment", "chore", "task"] as const;
export type CustomEntity = (typeof CUSTOM_ENTITIES)[number];
export const ENTITY_LABELS: Record<CustomEntity, string> = { product: "מוצרים", equipment: "ציוד", chore: "מטלות", task: "משימות" };

export async function listCustomFields(householdId: string) {
  return getDb().select().from(customFields).where(eq(customFields.householdId, householdId)).orderBy(asc(customFields.entity), asc(customFields.name));
}

export async function createCustomField(householdId: string, input: { entity: string; name: string; fieldType: string }) {
  if (!CUSTOM_ENTITIES.includes(input.entity as CustomEntity)) throw new HomeError("סוג פריט לא תקין");
  const fieldType = ["text", "number", "date", "checkbox"].includes(input.fieldType) ? (input.fieldType as "text" | "number" | "date" | "checkbox") : "text";
  try {
    await getDb().insert(customFields).values({ householdId, entity: input.entity as CustomEntity, name: required(input.name, "שם השדה", 40), fieldType });
  } catch {
    throw new HomeError("כבר קיים שדה בשם הזה");
  }
}

export async function deleteCustomField(householdId: string, id: string) {
  await getDb().delete(customFields).where(and(eq(customFields.id, id), eq(customFields.householdId, householdId)));
}

export async function customValuesFor(householdId: string, entity: CustomEntity, entityId: string) {
  const fields = (await listCustomFields(householdId)).filter((f) => f.entity === entity);
  if (!fields.length) return [];
  const values = await getDb().select().from(customFieldValues).where(and(inArray(customFieldValues.fieldId, fields.map((f) => f.id)), eq(customFieldValues.entityId, entityId)));
  return fields.map((f) => ({ id: f.id, name: f.name, fieldType: f.fieldType, value: values.find((v) => v.fieldId === f.id)?.value ?? "" }));
}

/** Custom field values for many items of one entity type: entityId -> fieldId -> value. */
export async function customValuesMap(householdId: string, entity: CustomEntity, entityIds: string[]) {
  const out = new Map<string, Record<string, string>>();
  const fields = (await listCustomFields(householdId)).filter((f) => f.entity === entity);
  if (!fields.length || !entityIds.length) return out;
  const values = await getDb()
    .select()
    .from(customFieldValues)
    .where(and(inArray(customFieldValues.fieldId, fields.map((f) => f.id)), inArray(customFieldValues.entityId, entityIds)));
  for (const v of values) {
    const rec = out.get(v.entityId) ?? {};
    rec[v.fieldId] = v.value ?? "";
    out.set(v.entityId, rec);
  }
  return out;
}

async function entityBelongsToHousehold(householdId: string, entity: CustomEntity, entityId: string) {
  const db = getDb();
  const table = entity === "product" ? products : entity === "equipment" ? equipment : entity === "chore" ? chores : tasks;
  const [row] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, entityId), eq(table.householdId, householdId))).limit(1);
  return Boolean(row);
}

export async function setCustomValue(householdId: string, fieldId: string, entityId: string, value: string) {
  const [f] = await getDb().select().from(customFields).where(and(eq(customFields.id, fieldId), eq(customFields.householdId, householdId))).limit(1);
  if (!f) throw new HomeError("השדה לא נמצא");
  if (!(await entityBelongsToHousehold(householdId, f.entity, entityId))) throw new HomeError("הפריט לא נמצא");
  let v = clean(value, 500);
  if (v && f.fieldType === "number") {
    const n = Number(v.replace(",", "."));
    if (!Number.isFinite(n)) throw new HomeError("הערך של ״" + f.name + "״ חייב להיות מספר");
    v = String(n);
  }
  if (v && f.fieldType === "date") {
    const d = parseDateInput(v);
    if (!d) throw new HomeError("התאריך של ״" + f.name + "״ לא תקין (יום/חודש/שנה)");
    v = dayKey(d);
  }
  if (f.fieldType === "checkbox") v = v === "1" || v === "true" || v === "on" ? "1" : "0";
  await getDb().insert(customFieldValues).values({ fieldId, entityId, value: v }).onConflictDoUpdate({ target: [customFieldValues.fieldId, customFieldValues.entityId], set: { value: v } });
}

export async function listCustomLists(householdId: string) {
  const db = getDb();
  const lists = await db.select().from(customLists).where(eq(customLists.householdId, householdId)).orderBy(asc(customLists.createdAt));
  const items = lists.length ? await db.select().from(customListItems).where(inArray(customListItems.listId, lists.map((l) => l.id))).orderBy(asc(customListItems.createdAt)) : [];
  return lists.map((l) => ({ ...l, items: items.filter((i) => i.listId === l.id).map((i) => ({ id: i.id, text: i.text, done: i.done })) }));
}

export async function createCustomList(householdId: string, name: string, description?: string | null) {
  await getDb().insert(customLists).values({ householdId, name: required(name, "שם הרשימה", 60), description: clean(description, 300) || null });
}

async function ownList(householdId: string, listId: string) {
  const [l] = await getDb().select().from(customLists).where(and(eq(customLists.id, listId), eq(customLists.householdId, householdId))).limit(1);
  if (!l) throw new HomeError("הרשימה לא נמצאה");
  return l;
}

export async function deleteCustomList(householdId: string, listId: string) {
  await ownList(householdId, listId);
  await getDb().delete(customLists).where(eq(customLists.id, listId));
}

export async function addCustomListItem(householdId: string, listId: string, text: string) {
  await ownList(householdId, listId);
  await getDb().insert(customListItems).values({ listId, text: required(text, "טקסט", 200) });
}

async function ownListItem(householdId: string, itemId: string) {
  const [row] = await getDb()
    .select({ id: customListItems.id })
    .from(customListItems)
    .innerJoin(customLists, eq(customLists.id, customListItems.listId))
    .where(and(eq(customListItems.id, itemId), eq(customLists.householdId, householdId)))
    .limit(1);
  if (!row) throw new HomeError("הפריט לא נמצא");
}

export async function toggleCustomListItem(householdId: string, itemId: string, done: boolean) {
  await ownListItem(householdId, itemId);
  await getDb().update(customListItems).set({ done }).where(eq(customListItems.id, itemId));
}

export async function deleteCustomListItem(householdId: string, itemId: string) {
  await ownListItem(householdId, itemId);
  await getDb().delete(customListItems).where(eq(customListItems.id, itemId));
}

export { isNull };
