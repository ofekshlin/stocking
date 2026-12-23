import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { userPreferences } from "@/db/schema";
import { auth } from "@/lib/auth";
import { listUserHouseholds } from "@/lib/households";


/** Exports the signed-in user's account data as JSON (SHL-94). */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  const db = getDb();
  const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, session.user.id)).limit(1);
  const households = await listUserHouseholds(session.user.id);
  const body = {
    exportedAt: new Date().toISOString(),
    user: { id: session.user.id, name: session.user.name, email: session.user.email, createdAt: session.user.createdAt },
    preferences: prefs ?? null,
    households,
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="stocking-account.json"',
      "cache-control": "no-store",
    },
  });
}
