import { describe, expect, it } from "vitest";
import { parseShoppingText } from "./shopping";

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
