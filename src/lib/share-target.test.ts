import { describe, expect, it } from "vitest";
import { afterAuthPath, extractSharedUrls, normalizeSharedUrl, pendingShareFrom, SHARE_CONTINUE_PATH, trimUrlPunctuation } from "./share-target";
import { openPendingShare, pendingShareCookieOptions, sealPendingShare, PENDING_SHARE_MAX_AGE } from "./share-cookie";

describe("extractSharedUrls", () => {
  it("uses the url field first", () => {
    expect(extractSharedUrls({ url: "https://example.com/r", text: "https://other.com/x" })).toEqual(["https://example.com/r", "https://other.com/x"]);
  });

  it("finds a link inside an SMS text", () => {
    expect(extractSharedUrls({ text: "אושר עד: החשבונית שלך https://osher.example.com/d/abc?id=1&p=2 תודה" })).toEqual([
      "https://osher.example.com/d/abc?id=1&p=2",
    ]);
  });

  it("falls back to the title", () => {
    expect(extractSharedUrls({ title: "קבלה https://example.com/receipt" })).toEqual(["https://example.com/receipt"]);
  });

  it("strips trailing sentence punctuation but keeps query parameters", () => {
    expect(trimUrlPunctuation("https://example.com/r?a=1&b=2.")).toBe("https://example.com/r?a=1&b=2");
    expect(extractSharedUrls({ text: "(ראו https://example.com/r?x=1)." })).toEqual(["https://example.com/r?x=1"]);
    expect(normalizeSharedUrl("https://example.com/wiki/A_(b)")).toBe("https://example.com/wiki/A_(b)");
  });

  it("returns several distinct links in order", () => {
    expect(extractSharedUrls({ text: "https://a.example/1 https://b.example/2 https://a.example/1" })).toEqual(["https://a.example/1", "https://b.example/2"]);
  });

  it("rejects non-http schemes, local and private addresses", () => {
    expect(extractSharedUrls({ url: "javascript:alert(1)" })).toEqual([]);
    expect(extractSharedUrls({ text: "ftp://example.com/a" })).toEqual([]);
    expect(normalizeSharedUrl("http://localhost:3000/x")).toBeNull();
    expect(normalizeSharedUrl("http://127.0.0.1/x")).toBeNull();
    expect(normalizeSharedUrl("http://192.168.1.5/x")).toBeNull();
    expect(normalizeSharedUrl("http://10.0.0.1/x")).toBeNull();
    expect(normalizeSharedUrl("http://169.254.169.254/latest")).toBeNull();
    expect(normalizeSharedUrl("https://user:pass@example.com/")).toBeNull();
  });

  it("handles empty shares and limits input length", () => {
    expect(pendingShareFrom({})).toEqual({ urls: [], noLink: true });
    expect(pendingShareFrom({ text: "שלום" })).toEqual({ urls: [], noLink: true });
    const long = "x".repeat(5000) + " https://example.com/late";
    expect(extractSharedUrls({ text: long })).toEqual([]);
  });
});

describe("pending share cookie", () => {
  it("round trips and hides the link", () => {
    const sealed = sealPendingShare({ urls: ["https://example.com/r?token=secret"], noLink: false });
    expect(sealed).not.toContain("example.com");
    expect(Buffer.from(sealed, "base64url").toString("utf8")).not.toContain("token");
    expect(openPendingShare(sealed)).toMatchObject({ urls: ["https://example.com/r?token=secret"], noLink: false });
    expect(openPendingShare(sealed)?.id).toBeTruthy();
  });

  it("expires after the short lifetime", () => {
    const now = 1_000_000;
    const sealed = sealPendingShare({ urls: ["https://example.com/r"], noLink: false }, now);
    expect(openPendingShare(sealed, now + (PENDING_SHARE_MAX_AGE - 5) * 1000)).not.toBeNull();
    expect(openPendingShare(sealed, now + (PENDING_SHARE_MAX_AGE + 1) * 1000)).toBeNull();
  });

  it("rejects tampered or missing values", () => {
    const sealed = sealPendingShare({ urls: ["https://example.com/r"], noLink: false });
    const buf = Buffer.from(sealed, "base64url");
    buf[buf.length - 1] ^= 1;
    expect(openPendingShare(buf.toString("base64url"))).toBeNull();
    expect(openPendingShare(undefined)).toBeNull();
    expect(openPendingShare("garbage")).toBeNull();
  });

  it("keeps a no-link share", () => {
    expect(openPendingShare(sealPendingShare({ urls: [], noLink: true }))).toMatchObject({ urls: [], noLink: true });
  });

  it("is HttpOnly, SameSite=Lax and short-lived", () => {
    const o = pendingShareCookieOptions();
    expect(o.httpOnly).toBe(true);
    expect(o.sameSite).toBe("lax");
    expect(o.path).toBe("/");
    expect(o.maxAge).toBeLessThanOrEqual(15 * 60);
  });
});

describe("redirects", () => {
  it("continues to the clean receipts page", () => {
    expect(SHARE_CONTINUE_PATH).toBe("/receipts?shared=1");
    expect(SHARE_CONTINUE_PATH).not.toContain("http");
  });

  it("returns to receipts only when a share is pending", () => {
    expect(afterAuthPath(true, "/inventory")).toBe("/receipts?shared=1");
    expect(afterAuthPath(true, "/onboarding")).toBe("/receipts?shared=1");
    expect(afterAuthPath(false, "/inventory")).toBe("/inventory");
    expect(afterAuthPath(false, "/onboarding")).toBe("/onboarding");
  });
});
