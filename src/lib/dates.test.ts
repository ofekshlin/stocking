import { describe, expect, it } from "vitest";
import { formatIsraeliInput, parseDateInput, parseFlexibleDate } from "./dates";

describe("Israeli date input", () => {
  it("parses dd/mm/yyyy and variants", () => {
    expect(parseFlexibleDate("23/12/2026")).toBe("2026-12-23");
    expect(parseFlexibleDate("3.1.2027")).toBe("2027-01-03");
    expect(parseFlexibleDate("05-02-26")).toBe("2026-02-05");
    expect(parseFlexibleDate("2026-12-23")).toBe("2026-12-23");
    expect(parseFlexibleDate("")).toBe("");
  });
  it("rejects invalid dates", () => {
    expect(parseFlexibleDate("31/02/2027")).toBeNull();
    expect(parseFlexibleDate("13/13/2026")).toBeNull();
    expect(parseFlexibleDate("abc")).toBeNull();
    expect(parseFlexibleDate("invalid-date")).toBeNull();
  });
  it("formats for display and keeps server parsing compatible", () => {
    expect(formatIsraeliInput("2026-12-23")).toBe("23/12/2026");
    expect(parseDateInput("23/12/2026")?.toISOString()).toBe("2026-12-23T12:00:00.000Z");
    expect(parseDateInput("2026-12-23")?.toISOString()).toBe("2026-12-23T12:00:00.000Z");
  });
});
