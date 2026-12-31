// Shared receipt links (SHL-145): pull http(s) links out of content shared to the app.
// Pure functions only, so they can be unit tested without Next.js.

export const MAX_SHARE_INPUT = 4000;
export const MAX_SHARE_URL = 2000;

const URL_PATTERN = /https?:\/\/[^\s<>"'`\u0590-\u05FF]+/gi;

function isPrivateIpv4(host: string): boolean {
  const p = host.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) return false;
  return (
    p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 169 && p[1] === 254) ||
    p[0] >= 224
  );
}

/** Removes sentence punctuation that often follows a link in an SMS, keeping balanced brackets and query strings. */
export function trimUrlPunctuation(raw: string): string {
  let s = raw;
  for (;;) {
    const before = s;
    s = s.replace(/[.,;:!?\u05BE'"\u05F3\u05F4]+$/u, "");
    if (s.endsWith(")") && (s.match(/\(/g) ?? []).length < (s.match(/\)/g) ?? []).length) s = s.slice(0, -1);
    if (s.endsWith("]") && (s.match(/\[/g) ?? []).length < (s.match(/\]/g) ?? []).length) s = s.slice(0, -1);
    if (s === before) return s;
  }
}

/** Returns the normalized URL if it is an acceptable public http(s) link, otherwise null. */
export function normalizeSharedUrl(raw: string): string | null {
  const candidate = trimUrlPunctuation(raw.trim());
  if (!candidate || candidate.length > MAX_SHARE_URL) return null;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (isPrivateIpv4(host)) return null;
  if (host.includes(":") && (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80"))) return null;
  return url.toString();
}

function linksIn(value: string | null | undefined): string[] {
  if (!value) return [];
  const text = value.slice(0, MAX_SHARE_INPUT);
  const found: string[] = [];
  // A bare "url" parameter is usually exactly the link.
  const whole = normalizeSharedUrl(text);
  if (whole && /^https?:\/\/\S+$/i.test(text.trim())) found.push(whole);
  for (const m of text.matchAll(URL_PATTERN)) {
    const n = normalizeSharedUrl(m[0]);
    if (n && !found.includes(n)) found.push(n);
  }
  return found;
}

export interface SharedContent {
  url?: string | null;
  text?: string | null;
  title?: string | null;
}

/** Unique acceptable links, preferring the `url` field, then `text`, then `title`. */
export function extractSharedUrls(content: SharedContent): string[] {
  const out: string[] = [];
  for (const field of [content.url, content.text, content.title]) {
    for (const link of linksIn(field)) if (!out.includes(link)) out.push(link);
  }
  return out.slice(0, 5);
}

export interface PendingShare {
  /** Acceptable links found in the shared content (may be empty). */
  urls: string[];
  /** True when something was shared but no usable link was found. */
  noLink: boolean;
}

/** Decides what a /share request leaves pending for the receipts page. */
export function pendingShareFrom(content: SharedContent): PendingShare {
  const urls = extractSharedUrls(content);
  return { urls, noLink: urls.length === 0 };
}

/** The share route always continues to the clean receipts page; never to a shared address. */
export const SHARE_CONTINUE_PATH = "/receipts?shared=1";

/** Where to send the user after sign-in or household selection. Only ever an internal path. */
export function afterAuthPath(hasPendingShare: boolean, fallback: "/inventory" | "/onboarding"): string {
  return hasPendingShare ? "/receipts?shared=1" : fallback;
}

/** Destination immediately after sign-in. */
export function postSignInPath(hasHousehold: boolean, hasPendingShare: boolean): string {
  return hasHousehold ? afterAuthPath(hasPendingShare, "/inventory") : "/onboarding";
}
