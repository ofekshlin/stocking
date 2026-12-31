import { and, asc, count, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { householdInvitations, householdMembers, households, user, userPreferences } from "@/db/schema";
import { INVITE_TTL_MS, generateInviteToken, generateJoinCode, normalizeJoinCode } from "./household-codes";
import { validateHouseholdName } from "./household-name";

export type HouseholdRole = "admin" | "member";

export class HouseholdError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "forbidden" | "already_member" | "last_admin" | "invalid",
  ) {
    super(message);
  }
}

async function uniqueJoinCode(): Promise<string> {
  const db = getDb();
  for (let i = 0; i < 10; i++) {
    const code = generateJoinCode();
    const existing = await db.select({ id: households.id }).from(households).where(eq(households.joinCode, code)).limit(1);
    if (!existing.length) return code;
  }
  throw new HouseholdError("Could not allocate a join code", "invalid");
}

export async function getMembership(householdId: string, userId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(householdMembers)
    .where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

async function requireAdmin(householdId: string, userId: string) {
  const m = await getMembership(householdId, userId);
  if (!m) throw new HouseholdError("Not a member of this household", "forbidden");
  if (m.role !== "admin") throw new HouseholdError("Only household admins can do this", "forbidden");
  return m;
}

async function setActiveIfNone(userId: string, householdId: string) {
  const db = getDb();
  const prefs = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  if (!prefs.length) {
    await db.insert(userPreferences).values({ userId, activeHouseholdId: householdId });
  } else if (!prefs[0].activeHouseholdId) {
    await db.update(userPreferences).set({ activeHouseholdId: householdId }).where(eq(userPreferences.userId, userId));
  }
}

/** Creates a household; the creator becomes its admin. */
export async function createHousehold(userId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 60) throw new HouseholdError("Invalid household name", "invalid");
  const db = getDb();
  const joinCode = await uniqueJoinCode();
  const [household] = await db.insert(households).values({ name: trimmed, joinCode, createdBy: userId }).returning();
  await db.insert(householdMembers).values({ householdId: household.id, userId, role: "admin" });
  await setActiveIfNone(userId, household.id);
  return household;
}

/** Renames a household. Only an admin of that household can do this. */
export async function renameHousehold(householdId: string, userId: string, name: string) {
  await requireAdmin(householdId, userId);
  const validated = validateHouseholdName(name);
  if (validated.error !== undefined) throw new HouseholdError(validated.error, "invalid");
  const db = getDb();
  const [updated] = await db
    .update(households)
    .set({ name: validated.name, updatedAt: new Date() })
    .where(eq(households.id, householdId))
    .returning();
  if (!updated) throw new HouseholdError("Household not found", "not_found");
  return updated;
}

async function addMember(householdId: string, userId: string, role: HouseholdRole) {
  const db = getDb();
  const existing = await getMembership(householdId, userId);
  if (existing) throw new HouseholdError("Already a member", "already_member");
  await db.insert(householdMembers).values({ householdId, userId, role });
  await setActiveIfNone(userId, householdId);
}

/** Joins a household using its short join code. */
export async function joinByCode(userId: string, rawCode: string) {
  const code = normalizeJoinCode(rawCode);
  const db = getDb();
  const [household] = await db.select().from(households).where(eq(households.joinCode, code)).limit(1);
  if (!household) throw new HouseholdError("Household not found", "not_found");
  await addMember(household.id, userId, "member");
  return household;
}

/** Creates an invitation link/token (optionally addressed to an email). Admins only. */
export async function createInvitation(householdId: string, actorId: string, opts: { email?: string; role?: HouseholdRole } = {}) {
  await requireAdmin(householdId, actorId);
  const db = getDb();
  const [invite] = await db
    .insert(householdInvitations)
    .values({
      householdId,
      email: opts.email?.trim().toLowerCase() || null,
      role: opts.role ?? "member",
      token: generateInviteToken(),
      invitedBy: actorId,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    })
    .returning();
  return invite;
}

/** Accepts an invitation token and joins the household. */
export async function acceptInvitation(userId: string, token: string) {
  const db = getDb();
  const [invite] = await db.select().from(householdInvitations).where(eq(householdInvitations.token, token)).limit(1);
  if (!invite || invite.revokedAt || invite.expiresAt.getTime() < Date.now()) {
    throw new HouseholdError("Invitation is invalid or expired", "not_found");
  }
  const [household] = await db.select().from(households).where(eq(households.id, invite.householdId)).limit(1);
  if (!household) throw new HouseholdError("Household not found", "not_found");
  const existing = await getMembership(household.id, userId);
  if (!existing) await addMember(household.id, userId, invite.role);
  if (!invite.acceptedAt && !invite.email) {
    // Link invitations are reusable until expiry; email invitations are single-use.
  } else if (invite.email) {
    await db.update(householdInvitations).set({ acceptedAt: new Date(), acceptedBy: userId }).where(eq(householdInvitations.id, invite.id));
  }
  return household;
}

export async function listUserHouseholds(userId: string) {
  const db = getDb();
  return db
    .select({ id: households.id, name: households.name, joinCode: households.joinCode, role: householdMembers.role, nickname: householdMembers.nickname })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, userId))
    .orderBy(asc(householdMembers.joinedAt));
}

export async function getActiveHousehold(userId: string) {
  const db = getDb();
  const list = await listUserHouseholds(userId);
  if (!list.length) return null;
  const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return list.find((h) => h.id === prefs?.activeHouseholdId) ?? list[0];
}

export async function switchHousehold(userId: string, householdId: string) {
  const m = await getMembership(householdId, userId);
  if (!m) throw new HouseholdError("Not a member of this household", "forbidden");
  const db = getDb();
  await db
    .insert(userPreferences)
    .values({ userId, activeHouseholdId: householdId })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { activeHouseholdId: householdId } });
}

export async function listMembers(householdId: string, actorId: string) {
  const m = await getMembership(householdId, actorId);
  if (!m) throw new HouseholdError("Not a member of this household", "forbidden");
  const db = getDb();
  return db
    .select({
      userId: householdMembers.userId,
      role: householdMembers.role,
      nickname: householdMembers.nickname,
      name: user.name,
      email: user.email,
      image: user.image,
      joinedAt: householdMembers.joinedAt,
    })
    .from(householdMembers)
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(asc(householdMembers.joinedAt));
}

async function adminCount(householdId: string) {
  const db = getDb();
  const [row] = await db
    .select({ n: count() })
    .from(householdMembers)
    .where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.role, "admin")));
  return row?.n ?? 0;
}

export async function setMemberRole(householdId: string, actorId: string, targetUserId: string, role: HouseholdRole) {
  await requireAdmin(householdId, actorId);
  const target = await getMembership(householdId, targetUserId);
  if (!target) throw new HouseholdError("Member not found", "not_found");
  if (target.role === "admin" && role === "member" && (await adminCount(householdId)) <= 1) {
    throw new HouseholdError("A household needs at least one admin", "last_admin");
  }
  const db = getDb();
  await db
    .update(householdMembers)
    .set({ role })
    .where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, targetUserId)));
}

export async function removeMember(householdId: string, actorId: string, targetUserId: string) {
  if (actorId !== targetUserId) await requireAdmin(householdId, actorId);
  const target = await getMembership(householdId, targetUserId);
  if (!target) throw new HouseholdError("Member not found", "not_found");
  if (target.role === "admin" && (await adminCount(householdId)) <= 1) {
    const db = getDb();
    const [others] = await db
      .select({ n: count() })
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, householdId), ne(householdMembers.userId, targetUserId)));
    if ((others?.n ?? 0) > 0) throw new HouseholdError("Promote another member to admin before leaving", "last_admin");
  }
  const db = getDb();
  await db.delete(householdMembers).where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, targetUserId)));
  await db
    .update(userPreferences)
    .set({ activeHouseholdId: null })
    .where(and(eq(userPreferences.userId, targetUserId), eq(userPreferences.activeHouseholdId, householdId)));
  // Delete the household when the last member leaves.
  const [remaining] = await db.select({ n: count() }).from(householdMembers).where(eq(householdMembers.householdId, householdId));
  if ((remaining?.n ?? 0) === 0) await db.delete(households).where(eq(households.id, householdId));
}

export async function setNickname(householdId: string, userId: string, nickname: string | null) {
  const m = await getMembership(householdId, userId);
  if (!m) throw new HouseholdError("Not a member of this household", "forbidden");
  const db = getDb();
  await db
    .update(householdMembers)
    .set({ nickname: nickname?.trim() || null })
    .where(and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, userId)));
}

export async function rotateJoinCode(householdId: string, actorId: string) {
  await requireAdmin(householdId, actorId);
  const db = getDb();
  const joinCode = await uniqueJoinCode();
  await db.update(households).set({ joinCode }).where(eq(households.id, householdId));
  return joinCode;
}
