import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pushConfigured, sendPushToUsers } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Sends a test notification to the signed-in user's devices. */
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return Response.json({ ok: false, message: "התראות Push לא מוגדרות בשרת" }, { status: 503 });
  const r = await sendPushToUsers([session.user.id], { title: "Stocking", body: "התראות לטלפון פועלות ✓", url: "/notifications", tag: "test" });
  return Response.json({ ok: r.sent > 0, ...r });
}
