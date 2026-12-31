// Fetching a digital receipt from a link (SHL-113), with basic SSRF protection.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class ReceiptLinkError extends Error {}

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const l = ip.toLowerCase();
    return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:127.");
  }
  const p = ip.split(".").map(Number);
  return (
    p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 169 && p[1] === 254) ||
    p[0] >= 224
  );
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ReceiptLinkError("הקישור לא תקין");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ReceiptLinkError("אפשר להדביק רק קישור http או https");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local")) throw new ReceiptLinkError("הקישור לא נתמך");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!ips.length) throw new ReceiptLinkError("לא הצלחנו למצוא את האתר של הקישור");
  if (ips.some(isPrivateIp)) throw new ReceiptLinkError("הקישור לא נתמך");
  return url;
}

export interface FetchedReceipt {
  kind: "pdf" | "html" | "text" | "image";
  bytes?: Uint8Array;
  text?: string;
  finalUrl: string;
}

const MAX_BYTES = 8 * 1024 * 1024;

const UNREACHABLE = "לא הצלחנו להתחבר לאתר של הקבלה מהשרת. אפשר להוריד את הקבלה כ־PDF ולהעלות אותה, או להדביק את הטקסט.";

/** Pairzon receipt pages are JavaScript apps on hosts that drop server connections.
 * The same receipt is published as a PDF on pdf.pairzon.com, which is reachable. */
export function pairzonPdfUrl(url: URL): URL | null {
  const host = url.hostname.toLowerCase();
  if (host === "pdf.pairzon.com") return null;
  if (host !== "pairzon.com" && !host.endsWith(".pairzon.com")) return null;
  if (!/\.html?$/i.test(url.pathname)) return null;
  const id = url.searchParams.get("id") ?? "";
  const prefix = url.searchParams.get("p") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  if (!/^\d{1,8}$/.test(prefix)) return null;
  return new URL("https://pdf.pairzon.com/pdf/" + id + "/" + prefix);
}

export async function fetchReceiptLink(raw: string): Promise<FetchedReceipt> {
  let url = await assertPublicUrl(raw);
  const pairzonPdf = pairzonPdfUrl(url);
  if (pairzonPdf) url = await assertPublicUrl(pairzonPdf.toString());
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Stocking/0.1; +https://github.com/ofekshlin/stocking)", Accept: "text/html,application/pdf,text/plain,*/*" },
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (!res) throw new ReceiptLinkError(UNREACHABLE);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      url = await assertPublicUrl(new URL(loc, url).toString());
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new ReceiptLinkError("האתר חסם את הגישה האוטומטית לקבלה. אפשר להוריד את הקבלה כ־PDF ולהעלות אותה, או להדביק את הטקסט.");
    }
    if (!res.ok) throw new ReceiptLinkError("הקישור החזיר שגיאה (" + res.status + ")");
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new ReceiptLinkError("הקבלה גדולה מדי");
    if (type.includes("pdf") || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) {
      return { kind: "pdf", bytes: buf, finalUrl: url.toString() };
    }
    if (type.startsWith("image/")) return { kind: "image", bytes: buf, finalUrl: url.toString() };
    const text = new TextDecoder("utf-8").decode(buf);
    return { kind: type.includes("html") || /<html/i.test(text) ? "html" : "text", text, finalUrl: url.toString() };
  }
  throw new ReceiptLinkError("יותר מדי הפניות בקישור");
}
