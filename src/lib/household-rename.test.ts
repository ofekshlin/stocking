import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "stocking-rename-test-"));
process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");

const state = vi.hoisted(() => ({
  userId: "admin" as string | null,
  pending: false,
  revalidate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: state.revalidate }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error("REDIRECT:" + path); },
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => state.userId ? { user: { id: state.userId } } : null } },
}));
vi.mock("@/lib/pending-share", () => ({ hasPendingShare: async () => state.pending }));

let h: typeof import("@/lib/households");
let actions: typeof import("@/app/household-actions");
let landing: typeof import("@/app/after-sign-in/route");
let householdId: string;
let secondId: string;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeAll(async () => {
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(drizzle(createClient({ url: process.env.TURSO_DATABASE_URL! })), { migrationsFolder: "./drizzle" });
  const { getDb } = await import("@/db");
  const { user } = await import("@/db/schema");
  for (const id of ["admin", "member", "outsider"]) {
    await getDb().insert(user).values({ id, name: id, email: id + "@example.com" });
  }
  h = await import("@/lib/households");
  actions = await import("@/app/household-actions");
  landing = await import("@/app/after-sign-in/route");
  const created = await h.createHousehold("admin", "Original");
  householdId = created.id;
  await h.joinByCode("member", created.joinCode);
  secondId = (await h.createHousehold("admin", "Second")).id;
});

beforeEach(async () => {
  state.userId = "admin";
  state.pending = false;
  await h.switchHousehold("admin", householdId);
  await h.renameHousehold(householdId, "admin", "Original");
  state.revalidate.mockClear();
});

describe("household routing", () => {
  it.each([
    [false, "/inventory"],
    [true, "/receipts?shared=1"],
  ])("switches household and redirects (pending share: %s)", async (pending, target) => {
    state.pending = pending as boolean;
    await expect(actions.switchHouseholdAction(form({ householdId: secondId }))).rejects.toThrow("REDIRECT:" + target);
    expect((await h.getActiveHousehold("admin"))?.id).toBe(secondId);
  });

  it("does not switch to a household the user does not belong to", async () => {
    state.userId = "outsider";
    await expect(actions.switchHouseholdAction(form({ householdId } ))).rejects.toThrow("Not a member");
  });

  it.each([
    ["admin", false, "/inventory"],
    ["admin", true, "/receipts?shared=1"],
    ["outsider", false, "/onboarding"],
    ["outsider", true, "/onboarding"],
    [null, false, "/login"],
  ])("routes %s after sign-in (pending share: %s)", async (userId, pending, target) => {
    state.userId = userId as string | null;
    state.pending = pending as boolean;
    const response = await landing.GET();
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(target);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("keeps the active household after sign-in", async () => {
    await h.switchHousehold("admin", secondId);
    const response = await landing.GET();
    expect(response.headers.get("location")).toBe("/inventory");
    expect((await h.getActiveHousehold("admin"))?.id).toBe(secondId);
  });
});

describe("renaming a household", () => {
  it("lets an admin rename, trims the name, and revalidates", async () => {
    const result = await actions.renameHouseholdAction({}, form({ householdId, name: "  הבית של אופק  " }));
    expect(result).toEqual({ success: "שם הבית נשמר" });
    expect((await h.getActiveHousehold("admin"))?.name).toBe("הבית של אופק");
    expect((await h.getActiveHousehold("member"))?.name).toBe("הבית של אופק");
    expect(state.revalidate).toHaveBeenCalledWith("/", "layout");
    expect(state.revalidate).toHaveBeenCalledWith("/settings/household");
  });

  it("accepts a name of exactly 60 characters", async () => {
    const name = "א".repeat(60);
    expect((await actions.renameHouseholdAction({}, form({ householdId, name: " " + name + " " }))).success).toBeTruthy();
    expect((await h.getActiveHousehold("admin"))?.name).toBe(name);
  });

  it.each(["", "   ", "א".repeat(61)])("rejects invalid names (%j)", async (name) => {
    expect((await actions.renameHouseholdAction({}, form({ householdId, name }))).error).toBeTruthy();
    await expect(h.renameHousehold(householdId, "admin", name)).rejects.toMatchObject({ code: "invalid" });
    expect((await h.getActiveHousehold("admin"))?.name).toBe("Original");
    expect(state.revalidate).not.toHaveBeenCalled();
  });

  it("rejects missing and non-text names", async () => {
    expect((await actions.renameHouseholdAction({}, form({ householdId }))).error).toBeTruthy();
    const data = form({ householdId });
    data.set("name", new Blob(["name"]), "name.txt");
    expect((await actions.renameHouseholdAction({}, data)).error).toBeTruthy();
    expect((await h.getActiveHousehold("admin"))?.name).toBe("Original");
  });

  it.each(["member", "outsider"])("prevents %s from renaming", async (userId) => {
    state.userId = userId;
    const result = await actions.renameHouseholdAction({}, form({ householdId, name: "Changed" }));
    expect(result.error).toBe("רק מנהל הבית יכול לשנות את שם הבית");
    await expect(h.renameHousehold(householdId, userId, "Changed")).rejects.toMatchObject({ code: "forbidden" });
    expect((await h.getActiveHousehold("admin"))?.name).toBe("Original");
    expect(state.revalidate).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    state.userId = null;
    await expect(actions.renameHouseholdAction({}, form({ householdId, name: "Changed" }))).rejects.toThrow("REDIRECT:/login");
    expect((await h.getActiveHousehold("admin"))?.name).toBe("Original");
  });
});
