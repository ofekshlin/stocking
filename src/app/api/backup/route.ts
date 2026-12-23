import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";
import { exportHouseholdBackup, inventoryCsv, movementsCsv, shoppingCsv } from "@/lib/backup";
import { dayKey } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Downloads a household backup (JSON) or a CSV export: ?format=json|inventory|shopping|movements (SHL-139). */
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  const household = await getActiveHousehold(session.user.id);
  if (!household) return Response.json({ error: "no household" }, { status: 404 });
  const format = new URL(req.url).searchParams.get("format") ?? "json";
  const stamp = dayKey(new Date());
  const file = (body: string, name: string, type: string) =>
    new Response(body, {
      headers: {
        "content-type": type,
        "content-disposition": 'attachment; filename="' + name + '"',
        "cache-control": "no-store",
      },
    });
  if (format === "inventory") return file(await inventoryCsv(household.id), "stocking-inventory-" + stamp + ".csv", "text/csv; charset=utf-8");
  if (format === "shopping") return file(await shoppingCsv(household.id), "stocking-shopping-" + stamp + ".csv", "text/csv; charset=utf-8");
  if (format === "movements") return file(await movementsCsv(household.id), "stocking-movements-" + stamp + ".csv", "text/csv; charset=utf-8");
  const backup = await exportHouseholdBackup(household.id);
  return file(JSON.stringify(backup, null, 2), "stocking-backup-" + stamp + ".json", "application/json; charset=utf-8");
}
