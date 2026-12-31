import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { shoppingItems, shoppingLists } from "@/db/schema";

export interface NavCounts {
  /** Unchecked items across the household's shopping lists. */
  shoppingCount: number;
}

/** Count shown on the shopping navigation badge for a signed-in household. */
export async function liveNavCounts(householdId: string): Promise<NavCounts> {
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
  return { shoppingCount };
}
