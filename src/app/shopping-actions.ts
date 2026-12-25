"use server";

import { revalidatePath } from "next/cache";
import { requireLiveViewer } from "@/lib/viewer";
import {
  ShoppingError,
  addItem,
  addManyFromText,
  addProductToList,
  autoFill,
  clearChecked,
  createList,
  deleteItem,
  deleteList,
  finishShopping,
  setChecked,
  setPicked,
  updateItem,
} from "@/lib/shopping";
import { addWeekMissingToShopping, weekStart } from "@/lib/recipes";
import { dayKey } from "@/lib/dates";

export interface ShoppingActionResult {
  ok: boolean;
  message: string;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
function num(fd: FormData, k: string): number | null {
  const v = str(fd, k).replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function run(fn: (householdId: string, userId: string) => Promise<string>): Promise<ShoppingActionResult> {
  const v = await requireLiveViewer();
  try {
    const message = await fn(v.household.id, v.userId);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    if (err instanceof ShoppingError) return { ok: false, message: err.message };
    console.error("[stocking] shopping action failed", err);
    return { ok: false, message: "משהו השתבש, נסו שוב" };
  }
}

export async function addShoppingItemAction(fd: FormData) {
  return run(async (h) => {
    const text = str(fd, "text");
    if (!text) throw new ShoppingError("כתבו מה להוסיף");
    const listId = str(fd, "listId");
    const quantity = num(fd, "quantity");
    const note = str(fd, "note") || null;
    if (/[\n,;]/.test(text) || /\s+ו\S/.test(text)) {
      const n = await addManyFromText(h, listId, text);
      return "נוספו " + n + " פריטים";
    }
    await addItem(h, listId, { name: text, quantity, note });
    return "נוסף לרשימה: " + text;
  });
}

export async function toggleShoppingItemAction(fd: FormData) {
  return run(async (h, u) => {
    await setChecked(h, str(fd, "itemId"), str(fd, "checked") === "1", u);
    return str(fd, "checked") === "1" ? "סומן כנאסף" : "הוחזר לרשימה";
  });
}

export async function pickShoppingItemAction(fd: FormData) {
  return run(async (h, u) => {
    await setPicked(h, str(fd, "itemId"), num(fd, "picked") ?? 0, u);
    return "עודכן";
  });
}

export async function updateShoppingItemAction(fd: FormData) {
  return run(async (h) => {
    await updateItem(h, str(fd, "itemId"), { quantity: num(fd, "quantity"), note: str(fd, "note") || null });
    return "הפריט עודכן";
  });
}

export async function deleteShoppingItemAction(fd: FormData) {
  return run(async (h) => {
    await deleteItem(h, str(fd, "itemId"));
    return "הפריט הוסר";
  });
}

export async function clearCheckedAction(fd: FormData) {
  return run(async (h) => {
    await clearChecked(h, str(fd, "listId"));
    return "הפריטים שנאספו נוקו";
  });
}

export async function autoFillAction(fd: FormData) {
  return run(async (h) => {
    const listId = str(fd, "listId");
    const r = await autoFill(h, listId);
    // SHL-117: also add ingredients missing for the recipes planned this week.
    const week = await addWeekMissingToShopping(h, weekStart(dayKey(new Date())), listId);
    const total = r.total + week.added;
    return total
      ? "נוספו " + total + " פריטים (" + r.low + " ממלאי נמוך · " + r.expiring + " עומדים לפוג · " + week.added + " חסרים למתכונים השבוע)"
      : "אין כרגע מוצרים במלאי נמוך, שעומדים לפוג או חסרים למתכונים השבוע";
  });
}

export async function finishShoppingAction(fd: FormData) {
  return run(async (h, u) => {
    const r = await finishShopping(h, str(fd, "listId"), u);
    if (!r.collected) return "לא סומנו פריטים";
    return r.collected + " פריטים נאספו, " + r.moved + " הועברו למלאי";
  });
}

export async function createListAction(fd: FormData) {
  return run(async (h) => {
    const l = await createList(h, str(fd, "name"));
    return "נוצרה הרשימה " + l.name;
  });
}

export async function deleteListAction(fd: FormData) {
  return run(async (h) => {
    await deleteList(h, str(fd, "listId"));
    return "הרשימה נמחקה";
  });
}

export async function addProductToShoppingAction(fd: FormData) {
  return run(async (h) => {
    const list = await addProductToList(h, str(fd, "productId"));
    return "נוסף לרשימה ״" + list.name + "״";
  });
}
