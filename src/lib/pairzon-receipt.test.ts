import { describe, expect, it } from "vitest";
import { pairzonPdfUrl } from "./receipt-link";
import { parsePairzonRuns } from "./pairzon-receipt";
import fixture from "./pairzon-receipt.fixture.json";
import type { PdfTextRun } from "./pairzon-pdf";

describe("pairzon receipt links", () => {
  it("maps a Pairzon html receipt link to the reachable PDF", () => {
    const url = new URL("https://osher.pairzon.com/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.html?id=11111111-2222-3333-4444-555555555555&p=1247");
    expect(pairzonPdfUrl(url)?.toString()).toBe("https://pdf.pairzon.com/pdf/11111111-2222-3333-4444-555555555555/1247");
  });

  it("ignores unrelated links and unsafe parameters", () => {
    expect(pairzonPdfUrl(new URL("https://example.com/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.html?id=11111111-2222-3333-4444-555555555555&p=1"))).toBeNull();
    expect(pairzonPdfUrl(new URL("https://osher.pairzon.com/receipt.html?id=../secret&p=1"))).toBeNull();
    expect(pairzonPdfUrl(new URL("https://pdf.pairzon.com/pdf/11111111-2222-3333-4444-555555555555/1247"))).toBeNull();
  });
});

describe("pairzon receipt parsing", () => {
  it("reads Osher Ad line items, quantities and the receipt total", () => {
    const parsed = parsePairzonRuns(fixture as PdfTextRun[]);
    expect(parsed.storeName).toBe("אושר עד");
    expect(parsed.purchasedOn).toBe("2026-12-30");
    expect(parsed.total).toBe(482.18);
    expect(parsed.items).toHaveLength(23);
    const sum = parsed.items.reduce((s, item) => s + (item.price ?? 0), 0);
    expect(Math.round(sum * 100) / 100).toBe(482.18);
    expect(parsed.items[0]).toMatchObject({ name: "המבורגר פרמיום טחון", quantity: 1.11, price: 89.01 });
    expect(parsed.items.find((item) => item.name.includes("מוצרלה 2 לפיצה"))).toMatchObject({ quantity: 2, price: 59.8 });
    expect(parsed.items.some((item) => /\bב\b/.test(item.name) && /\d/.test(item.name))).toBe(false);
  });
});
