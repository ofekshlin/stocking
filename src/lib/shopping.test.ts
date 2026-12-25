import { describe, expect, it } from "vitest";
import { parseShoppingLine, parseShoppingText } from "./shopping";

describe("parseShoppingText", () => {
  it("splits pasted lists and reads quantities", () => {
    expect(parseShoppingText("2 חלב, לחם ו-3 עגבניות\n- ביצים x2")).toEqual([
      { name: "חלב", quantity: 2 },
      { name: "לחם", quantity: null },
      { name: "עגבניות", quantity: 3 },
      { name: "ביצים", quantity: 2 },
    ]);
  });
});

describe("parseShoppingText list markers", () => {
  it("never keeps a leading dash glued to a quantity", () => {
    expect(parseShoppingText("-3 עגבניות")).toEqual([{ name: "עגבניות", quantity: 3 }]);
    expect(parseShoppingText("–2 חלב")).toEqual([{ name: "חלב", quantity: 2 }]);
    expect(parseShoppingText("• לחם")).toEqual([{ name: "לחם", quantity: null }]);
    expect(parseShoppingText("1. ביצים")).toEqual([{ name: "ביצים", quantity: null }]);
  });
});

describe("parseShoppingLine", () => {
  it("normalizes a single entry without splitting names", () => {
    expect(parseShoppingLine("-3 עגבניות")).toEqual({ name: "עגבניות", quantity: 3 });
    expect(parseShoppingLine("לחם וחמאה")).toEqual({ name: "לחם וחמאה", quantity: null });
    expect(parseShoppingLine("---")).toBeNull();
  });
});
