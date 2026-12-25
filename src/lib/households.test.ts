import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// Use a throwaway local libSQL file for this test run.
const dir = mkdtempSync(join(tmpdir(), "stocking-test-"));
process.env.TURSO_DATABASE_URL = "file:" + join(dir, "test.db");

type Households = typeof import("@/lib/households");
let h: Households;

beforeAll(async () => {
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  await migrate(drizzle(createClient({ url: process.env.TURSO_DATABASE_URL! })), { migrationsFolder: "./drizzle" });
  const { getDb } = await import("@/db");
  const { user } = await import("@/db/schema");
  const db = getDb();
  for (const id of ["u1", "u2", "u3"]) {
    await db.insert(user).values({ id, name: "User " + id, email: id + "@example.com" });
  }
  h = await import("@/lib/households");
});

describe("households", () => {
  let householdId = "";
  let joinCode = "";

  it("creates a household with the creator as admin", async () => {
    const created = await h.createHousehold("u1", "הבית של אופק");
    householdId = created.id;
    joinCode = created.joinCode;
    const active = await h.getActiveHousehold("u1");
    expect(active?.id).toBe(householdId);
    expect(active?.role).toBe("admin");
  });

  it("lets another user join by code (case-insensitive)", async () => {
    const joined = await h.joinByCode("u2", joinCode.toLowerCase());
    expect(joined.id).toBe(householdId);
    await expect(h.joinByCode("u2", joinCode)).rejects.toMatchObject({ code: "already_member" });
    const members = await h.listMembers(householdId, "u2");
    expect(members).toHaveLength(2);
  });

  it("supports invitation links", async () => {
    const invite = await h.createInvitation(householdId, "u1");
    await expect(h.createInvitation(householdId, "u2")).rejects.toMatchObject({ code: "forbidden" });
    const joined = await h.acceptInvitation("u3", invite.token);
    expect(joined.id).toBe(householdId);
    await expect(h.acceptInvitation("u3", "bad-token")).rejects.toMatchObject({ code: "not_found" });
  });

  it("switches between multiple households", async () => {
    const second = await h.createHousehold("u2", "בית של סבתא");
    expect((await h.getActiveHousehold("u2"))?.id).toBe(householdId);
    await h.switchHousehold("u2", second.id);
    expect((await h.getActiveHousehold("u2"))?.id).toBe(second.id);
    expect(await h.listUserHouseholds("u2")).toHaveLength(2);
    await expect(h.switchHousehold("u3", second.id)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("enforces roles and keeps at least one admin", async () => {
    await expect(h.setMemberRole(householdId, "u2", "u3", "admin")).rejects.toMatchObject({ code: "forbidden" });
    await h.setMemberRole(householdId, "u1", "u2", "admin");
    await h.setMemberRole(householdId, "u1", "u1", "member");
    await expect(h.setMemberRole(householdId, "u2", "u2", "member")).rejects.toMatchObject({ code: "last_admin" });
  });

  it("removes members and lets members leave", async () => {
    await h.removeMember(householdId, "u3", "u3");
    expect(await h.listMembers(householdId, "u1")).toHaveLength(2);
    await expect(h.removeMember(householdId, "u1", "u2")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("rotates the join code", async () => {
    const next = await h.rotateJoinCode(householdId, "u2");
    expect(next).not.toBe(joinCode);
    await expect(h.joinByCode("u3", joinCode)).rejects.toMatchObject({ code: "not_found" });
  });
});
