// Short-lived encrypted cookie holding a receipt link shared to the app (SHL-145).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { PendingShare } from "./share-target";

export interface StoredPendingShare extends PendingShare {
  id: string;
}

export const PENDING_SHARE_COOKIE = "stocking_pending_share";
export const PENDING_SHARE_MAX_AGE = 15 * 60; // seconds; enough time to sign in and pick a household

interface Payload extends PendingShare {
  exp: number; // epoch ms
  id: string; // random id so the client can tell a new share from one it already handled
}

function key(): Buffer {
  // Derived from the auth secret so the link (which may contain an access token) is not readable from the cookie.
  const secret = process.env.BETTER_AUTH_SECRET || process.env.STOCKING_SHARE_SECRET || "stocking-dev-share-cookie";
  return createHash("sha256").update("stocking-pending-share:" + secret).digest();
}

export function sealPendingShare(share: PendingShare, now = Date.now()): string {
  const payload: Payload = { urls: share.urls, noLink: share.noLink, id: randomBytes(6).toString("hex"), exp: now + PENDING_SHARE_MAX_AGE * 1000 };
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

export function openPendingShare(value: string | undefined | null, now = Date.now()): StoredPendingShare | null {
  if (!value || value.length > 3800) return null;
  try {
    const buf = Buffer.from(value, "base64url");
    if (buf.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    const json = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
    const p = JSON.parse(json) as Payload;
    if (typeof p.exp !== "number" || p.exp < now) return null;
    if (!Array.isArray(p.urls) || !p.urls.every((u) => typeof u === "string")) return null;
    return { urls: p.urls, noLink: Boolean(p.noLink) || p.urls.length === 0, id: typeof p.id === "string" ? p.id : "" };
  } catch {
    return null;
  }
}

export function pendingShareCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: PENDING_SHARE_MAX_AGE,
  };
}
