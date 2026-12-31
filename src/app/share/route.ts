import { NextResponse, type NextRequest } from "next/server";
import { pendingShareFrom, SHARE_CONTINUE_PATH, MAX_SHARE_INPUT } from "@/lib/share-target";
import { PENDING_SHARE_COOKIE, pendingShareCookieOptions, sealPendingShare } from "@/lib/share-cookie";

export const dynamic = "force-dynamic";

const clip = (v: string | null) => (v == null ? null : v.slice(0, MAX_SHARE_INPUT));

/** Web Share Target (GET) for the installed Android app. Never logs the shared content. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const pending = pendingShareFrom({ url: clip(sp.get("url")), text: clip(sp.get("text")), title: clip(sp.get("title")) });
  const response = NextResponse.redirect(new URL(SHARE_CONTINUE_PATH, request.nextUrl.origin), 303);
  response.cookies.set(PENDING_SHARE_COOKIE, sealPendingShare(pending), pendingShareCookieOptions());
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
