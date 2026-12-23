import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Fingerprint of the active household's shared data (SHL-93).
 * Combines row counts and latest timestamps/ids of the tables household members share.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ version: null }, { status: 401 });
  const household = await getActiveHousehold(session.user.id);
  if (!household) return Response.json({ version: null });
  const h = household.id;
  const result = await getDb().run(sql`
    select
      (select count(*) || ':' || coalesce(max(updated_at), 0) || ':' || coalesce(sum(quantity), 0) from stock_batches where household_id = ${h}) as batches,
      (select count(*) || ':' || coalesce(max(created_at), 0) || ':' || coalesce(max(undone_at), 0) from stock_movements where household_id = ${h}) as movements,
      (select count(*) || ':' || coalesce(max(updated_at), 0) from products where household_id = ${h}) as products,
      (select count(*) || ':' || coalesce(group_concat(id || coalesce(checked_at, '') || coalesce(quantity, '') || picked_quantity || coalesce(note, '')), '')
         from shopping_items where list_id in (select id from shopping_lists where household_id = ${h})) as shopping,
      (select count(*) || ':' || coalesce(group_concat(id || name), '') from shopping_lists where household_id = ${h}) as lists,
      (select count(*) || ':' || coalesce(max(updated_at), 0) from recipes where household_id = ${h}) as recipes,
      (select count(*) || ':' || coalesce(group_concat(id || date || meal || coalesce(recipe_id, '') || coalesce(title, '')), '') from meal_plan_entries where household_id = ${h}) as plan,
      (select count(*) || ':' || coalesce(group_concat(id || coalesce(last_done_at, '') || coalesce(next_due_at, '') || title), '') from chores where household_id = ${h}) as chores,
      (select count(*) || ':' || coalesce(group_concat(id || coalesce(done_at, '') || title), '') from tasks where household_id = ${h}) as tasks,
      (select count(*) from household_members where household_id = ${h}) as members,
      (select count(*) || ':' || coalesce(group_concat(field_id || entity_id || coalesce(value, '')), '') from custom_field_values
         where field_id in (select id from custom_fields where household_id = ${h})) as custom_values,
      (select count(*) from equipment where household_id = ${h}) as equipment,
      (select count(*) from custom_list_items where list_id in (select id from custom_lists where household_id = ${h})) as custom_items
  `);
  const row = result.rows[0] ?? {};
  const text = Object.values(row).join("|") + "|" + h;
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return Response.json({ version: hash.toString(36) + "-" + text.length }, { headers: { "Cache-Control": "no-store" } });
}
