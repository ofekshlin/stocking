import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pushConfigured, removePushSubscription, savePushSubscription, vapidPublicKey, type PushSubscriptionInput } from "@/lib/push";
import { saveNotificationSettings } from "@/lib/alerts";

export const dynamic = "force-dynamic";

async function userId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

/** Public VAPID key for PushManager.subscribe. */
export async function GET() {
  return Response.json({ configured: pushConfigured(), publicKey: vapidPublicKey() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const sub = (await req.json()) as PushSubscriptionInput;
    await savePushSubscription(uid, sub);
    await saveNotificationSettings(uid, { pushEnabled: true });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "invalid subscription" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const uid = await userId();
  if (!uid) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (body.endpoint) await removePushSubscription(uid, body.endpoint);
  await saveNotificationSettings(uid, { pushEnabled: false });
  return Response.json({ ok: true });
}
