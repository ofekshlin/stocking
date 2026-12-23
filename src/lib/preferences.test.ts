import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, PREFERENCES_BOOT_SCRIPT, parsePreferences, resolveTheme } from "@/lib/preferences";
import { generateInviteToken, generateJoinCode, isValidJoinCode, normalizeJoinCode } from "@/lib/household-codes";

describe("preferences", () => {
  it("returns defaults for empty or invalid input", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("not json")).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(JSON.stringify({ theme: "neon", palette: "x", fontSize: 3 }))).toEqual(DEFAULT_PREFERENCES);
  });

  it("keeps valid stored values", () => {
    expect(parsePreferences(JSON.stringify({ theme: "dark", palette: "ocean", fontSize: "large" }))).toEqual({
      theme: "dark",
      palette: "ocean",
      fontSize: "large",
    });
  });

  it("resolves auto mode from the system preference", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("boot script is valid JavaScript", () => {
    expect(() => new Function(PREFERENCES_BOOT_SCRIPT)).not.toThrow();
  });
});

describe("household codes", () => {
  it("generates valid join codes", () => {
    for (let i = 0; i < 50; i++) expect(isValidJoinCode(generateJoinCode())).toBe(true);
  });

  it("normalizes user input", () => {
    expect(normalizeJoinCode(" home-7kq2 ")).toBe("HOME-7KQ2");
    expect(normalizeJoinCode("7kq2")).toBe("HOME-7KQ2");
    expect(normalizeJoinCode("")).toBe("");
  });

  it("generates unique invite tokens", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateInviteToken()));
    expect(tokens.size).toBe(100);
    expect(generateInviteToken()).toMatch(/^[0-9a-f]{48}$/);
  });
});
