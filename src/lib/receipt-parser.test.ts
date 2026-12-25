import { describe, expect, it } from "vitest";
import { htmlToText, isHouseholdItemName, parseReceiptText } from "./receipt-parser";
import { parseCommand, resolveDatePhrase } from "./commands";
import { parseIngredientLine, parseRecipeHtml, parseRecipeText } from "./recipe-import";
import { matchProduct } from "./receipts";
import { weekStart } from "./recipes";

const receipt = `שופרסל דיל
סניף רמת גן
תאריך 21/12/2026 18:42
7290000066318 חלב תנובה 3% 1 ליטר        6.90
2 X 5.90 לחם אחיד פרוס                 11.80
עגבניות 0.532 ק"ג                        6.86
נייר טואלט 32 גלילים                    29.90
הנחת מועדון                             -3.00
סה"כ לתשלום                             67.36
אשראי                                   67.36`;

describe("receipt parsing", () => {
  it("extracts items, quantities, store, date and total", () => {
    const r = parseReceiptText(receipt);
    expect(r.storeName).toBe("שופרסל");
    expect(r.purchasedOn).toBe("2026-12-21");
    expect(r.total).toBe(67.36);
    expect(r.items.map((i) => [i.name, i.quantity])).toEqual([
      ["חלב תנובה 3% 1 ליטר", 1],
      ["לחם אחיד פרוס", 2],
      ["עגבניות", 0.532],
      ["נייר טואלט 32 גלילים", 1],
    ]);
    expect(r.items[0].barcode).toBe("7290000066318");
  });
  it("detects household items", () => {
    expect(isHouseholdItemName("נייר טואלט 32 גלילים")).toBe(true);
    expect(isHouseholdItemName("עגבניות")).toBe(false);
  });
  it("reads html receipts", () => {
    const text = htmlToText("<table><tr><td>חלב</td><td>6.90</td></tr></table>");
    expect(parseReceiptText(text).items[0]).toMatchObject({ name: "חלב", price: 6.9 });
  });
  it("matches receipt lines to catalog products", () => {
    const catalog = [{ id: "1", name: "חלב" }, { id: "2", name: "לחם" }];
    expect(matchProduct("חלב תנובה 3% 1 ליטר", catalog)?.id).toBe("1");
    expect(matchProduct("שוקולד", catalog)).toBeNull();
  });
});

describe("Hebrew commands", () => {
  it("parses updates and queries", () => {
    expect(parseCommand("השתמשתי ב־2 ביצים")).toEqual({ type: "consume", product: "ביצים", quantity: 2, all: false });
    expect(parseCommand("קניתי חלב עד יום שלישי")).toEqual({ type: "purchase", product: "חלב", quantity: 1, expiryText: "יום שלישי" });
    expect(parseCommand("תוסיף 3 עגבניות לרשימה")).toEqual({ type: "shopping_add", product: "עגבניות", quantity: 3 });
    expect(parseCommand("כמה חלב יש?")).toEqual({ type: "query", product: "חלב" });
    expect(parseCommand("נגמר החלב")).toMatchObject({ type: "consume", all: true });
  });
  it("resolves date phrases", () => {
    expect(resolveDatePhrase("מחר", "2026-12-23")).toBe("2026-12-24");
    expect(resolveDatePhrase("יום שלישי", "2026-12-23")).toBe("2026-12-29");
    expect(resolveDatePhrase("30/12", "2026-12-23")).toBe("2026-12-30");
  });
});

describe("recipe import", () => {
  it("parses ingredient lines", () => {
    expect(parseIngredientLine("2 כוסות קמח")).toMatchObject({ name: "קמח", quantity: 2, unitName: "כוס" });
    expect(parseIngredientLine("3 ביצים")).toMatchObject({ name: "ביצים", quantity: 3 });
  });
  it("parses pasted recipe text", () => {
    const r = parseRecipeText("שקשוקה\nמצרכים\n4 ביצים\nאופן ההכנה\nמטגנים");
    expect(r.title).toBe("שקשוקה");
    expect(r.ingredients[0].name).toBe("ביצים");
    expect(r.instructions).toBe("מטגנים");
  });
  it("reads schema.org JSON-LD", () => {
    const html = `<script type="application/ld+json">{"@type":"Recipe","name":"פסטה","recipeIngredient":["200 גרם פסטה"],"recipeInstructions":[{"@type":"HowToStep","text":"מבשלים"}],"recipeYield":"4"}</script>`;
    const r = parseRecipeHtml(html, "https://example.com");
    expect(r?.title).toBe("פסטה");
    expect(r?.servings).toBe(4);
    expect(r?.instructions).toBe("מבשלים");
  });
  it("weeks start on Sunday", () => {
    expect(weekStart("2026-12-23")).toBe("2026-12-20");
  });
});
