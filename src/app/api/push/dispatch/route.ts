import { dispatchReminders, pushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * Scheduled reminder dispatch (SHL-135), meant to be called once a day by a scheduler
 * (e.g. Vercel Cron) with "Authorization: Bearer <CRON_SECRET>". Disabled when CRON_SECRET is unset.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "not configured" }, { status: 503 });
  if (req.headers.get("authorization") !== "Bearer " + secret) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return Response.json({ error: "push not configured" }, { status: 503 });
  return Response.json(await dispatchReminders());
}
