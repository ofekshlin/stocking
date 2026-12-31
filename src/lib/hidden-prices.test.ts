import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DemoStoreProvider } from "@/components/demo-store";
import { ProductScreen } from "@/components/screens/product-screen";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ReceiptReview } from "@/components/receipts/receipt-review";
import { SAMPLE_PRODUCTS } from "./sample-data";

vi.mock("@/app/receipt-actions", () => ({
  addReceiptItemAction: vi.fn(),
  appendReceiptTextAction: vi.fn(),
  confirmReceiptAction: vi.fn(),
  deleteReceiptItemAction: vi.fn(),
  discardReceiptAction: vi.fn(),
  updateReceiptHeaderAction: vi.fn(),
  updateReceiptItemAction: vi.fn(),
}));

const PRICE_TEXT = /₪|מחיר|מחירים|הוצאות|הערכת עלות|formatPrice|addPriceAction/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /.(tsx|ts)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [p] : [];
  });
}

describe("hidden prices (SHL-147)", () => {
  it("does not include price displays or price inputs in any screen", () => {
    const screens = [
      ...files("src/components"),
      ...files("src/app").filter((f) => f.endsWith(".tsx")),
      "src/lib/sample-data.ts",
    ];
    expect(screens.filter((f) => PRICE_TEXT.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  it("renders demo products without prices", () => {
    for (const p of SAMPLE_PRODUCTS) {
      const html = renderToStaticMarkup(h(DemoStoreProvider, null, h(ProductScreen, { id: p.id })));
      expect(html).toContain(p.name);
      expect(html).not.toMatch(PRICE_TEXT);
    }
  });

  it("keeps the stores tab for managing stores", () => {
    const html = renderToStaticMarkup(h(CatalogNav, { active: "/catalog/stores" }));
    expect(html).toContain('href="/catalog/stores"');
    expect(html).toContain("חנויות");
    expect(html).not.toMatch(PRICE_TEXT);
  });

  it("renders receipt review with editable quantity and unit and no price", () => {
    const html = renderToStaticMarkup(
      h(
        DemoStoreProvider,
        null,
        h(ReceiptReview, {
          receipt: { id: "r1", status: "review", storeName: "חנות", purchasedOn: "2026-12-31", extraction: "plain-text", source: "text", sourceUrl: null },
          items: [{ id: "i1", rawName: "בצל", barcode: null, quantity: 2, productId: null, kind: "food", included: true, bestBefore: null, locationId: null, unitId: "u1" }],
          products: [],
          locations: [],
          units: [{ id: "u1", name: "יחידה", measured: false }],
          aiNotice: false,
        }),
      ),
    );
    expect(html).toContain("כמות של בצל");
    expect(html).toContain("יחידת כמות של בצל");
    expect(html).not.toMatch(PRICE_TEXT);
  });
});
