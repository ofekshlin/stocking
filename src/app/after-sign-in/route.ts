import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";
import { hasPendingShare } from "@/lib/pending-share";
import { postSignInPath } from "@/lib/share-target";

export const dynamic = "force-dynamic";

/** Landing route after Google sign-in. /onboarding itself remains available for managing households. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  let target = "/login";
  if (session) {
    const household = await getActiveHousehold(session.user.id);
    target = postSignInPath(Boolean(household), household ? await hasPendingShare() : false);
  }
  return new NextResponse(null, {
    status: 307,
    headers: { Location: target, "Cache-Control": "no-store" },
  });
}
