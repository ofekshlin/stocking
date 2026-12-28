import { and, count, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, shoppingItems, shoppingLists, tasks } from "@/db/schema";
import { addDays, dayKey } from "@/lib/dates";
import { SAMPLE_SHOPPING } from "@/lib/sample-data";

export interface NavCounts {
  /** Unchecked items across the household's shopping lists. */
  shoppingCount: number;
  /** Open household tasks plus recurring chores that are due today or overdue. */
  householdCount: number;
}

// Demo household screen: recurring chores with their next due day, and tasks.
const DEMO_CHORES = [
  { title: "החלפת פילטר מים (תמי 4)", nextDue: "2026-12-27" },
  { title: "ניקוי אבנית במכונת קפה", nextDue: "2027-01-05" },
];
const DEMO_TASKS = [{ title: "להזמין נורות לד למטבח", done: false }];

/** Counts shown on the shopping and household navigation badges while signed out (demo mode). */
export function demoNavCounts(now: Date = new Date()): NavCounts {
  const weekAhead = dayKey(addDays(now, 7));
  const shoppingCount = SAMPLE_SHOPPING.flatMap((d) => d.items).filter((i) => !i.done).length;
  const dueChores = DEMO_CHORES.filter((c) => c.nextDue <= weekAhead).length;
  const openTasks = DEMO_TASKS.filter((t) => !t.done).length;
  return { shoppingCount, householdCount: dueChores + openTasks };
}

/** Counts shown on the shopping and household navigation badges for a signed-in household. */
export async function liveNavCounts(householdId: string, now: Date = new Date()): Promise<NavCounts> {
  const db = getDb();
  const lists = await db.select({ id: shoppingLists.id }).from(shoppingLists).where(eq(shoppingLists.householdId, householdId));
  let shoppingCount = 0;
  if (lists.length) {
    const [row] = await db
      .select({ n: count() })
      .from(shoppingItems)
      .where(and(inArray(shoppingItems.listId, lists.map((l) => l.id)), isNull(shoppingItems.checkedAt)));
    shoppingCount = row?.n ?? 0;
  }
  const [openTasks] = await db
    .select({ n: count() })
    .from(tasks)
    .where(and(eq(tasks.householdId, householdId), isNull(tasks.doneAt)));
  const [dueChores] = await db
    .select({ n: count() })
    .from(chores)
    .where(and(eq(chores.householdId, householdId), isNotNull(chores.nextDueAt), lte(chores.nextDueAt, addDays(now, 7))));
  return { shoppingCount, householdCount: (openTasks?.n ?? 0) + (dueChores?.n ?? 0) };
}
