"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPendingShare } from "@/lib/pending-share";
import { afterAuthPath } from "@/lib/share-target";
import { validateHouseholdName } from "@/lib/household-name";
import {
  HouseholdError,
  acceptInvitation,
  createHousehold,
  createInvitation,
  getMembership,
  joinByCode,
  removeMember,
  renameHousehold,
  rotateJoinCode,
  setMemberRole,
  setNickname,
  switchHousehold,
  type HouseholdRole,
} from "@/lib/households";

export interface ActionState {
  error?: string;
  success?: string;
  inviteUrl?: string;
}

async function requireUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return session.user.id;
}

function toMessage(err: unknown): string {
  if (err instanceof HouseholdError) {
    switch (err.code) {
      case "not_found":
        return "לא נמצא בית או הזמנה מתאימים";
      case "forbidden":
        return "אין לך הרשאה לבצע את הפעולה הזו";
      case "already_member":
        return "אתם כבר חברים בבית הזה";
      case "last_admin":
        return "צריך שלפחות מנהל אחד יישאר בבית. קדמו חבר אחר למנהל לפני כן";
      default:
        return "הפרטים שהוזנו אינם תקינים";
    }
  }
  console.error(err);
  return "משהו השתבש, נסו שוב";
}

export async function createHouseholdAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  try {
    await createHousehold(userId, String(formData.get("name") ?? ""));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/", "layout");
  redirect(afterAuthPath(await hasPendingShare(), "/inventory"));
}

export async function joinByCodeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  try {
    await joinByCode(userId, String(formData.get("code") ?? ""));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/", "layout");
  redirect(afterAuthPath(await hasPendingShare(), "/inventory"));
}

export async function acceptInvitationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  try {
    await acceptInvitation(userId, String(formData.get("token") ?? ""));
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/", "layout");
  redirect(afterAuthPath(await hasPendingShare(), "/inventory"));
}

export async function createInvitationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  try {
    const invite = await createInvitation(String(formData.get("householdId") ?? ""), userId, {
      email: String(formData.get("email") ?? "") || undefined,
    });
    const h = await headers();
    const origin = process.env.BETTER_AUTH_URL || (h.get("origin") ?? "");
    return { success: "קישור הזמנה נוצר (בתוקף לשבוע)", inviteUrl: origin + "/join?invite=" + invite.token };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function switchHouseholdAction(formData: FormData) {
  const userId = await requireUserId();
  await switchHousehold(userId, String(formData.get("householdId") ?? ""));
  revalidatePath("/", "layout");
  redirect(afterAuthPath(await hasPendingShare(), "/inventory"));
}

export async function setRoleAction(formData: FormData) {
  const userId = await requireUserId();
  const role = String(formData.get("role")) === "admin" ? "admin" : "member";
  await setMemberRole(String(formData.get("householdId") ?? ""), userId, String(formData.get("userId") ?? ""), role as HouseholdRole);
  revalidatePath("/settings/household");
}

export async function removeMemberAction(formData: FormData) {
  const userId = await requireUserId();
  const householdId = String(formData.get("householdId") ?? "");
  const target = String(formData.get("userId") ?? "") || userId;
  await removeMember(householdId, userId, target);
  revalidatePath("/", "layout");
  if (target === userId) redirect("/onboarding");
}

export async function renameHouseholdAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await requireUserId();
  const householdId = String(formData.get("householdId") ?? "");
  try {
    const membership = await getMembership(householdId, userId);
    if (!membership || membership.role !== "admin") {
      return { error: "רק מנהל הבית יכול לשנות את שם הבית" };
    }
    const validated = validateHouseholdName(formData.get("name"));
    if (validated.error !== undefined) return { error: validated.error };
    await renameHousehold(householdId, userId, validated.name);
  } catch (err) {
    return { error: toMessage(err) };
  }
  revalidatePath("/", "layout");
  revalidatePath("/settings/household");
  return { success: "שם הבית נשמר" };
}

export async function setNicknameAction(formData: FormData) {
  const userId = await requireUserId();
  await setNickname(String(formData.get("householdId") ?? ""), userId, String(formData.get("nickname") ?? ""));
  revalidatePath("/settings/household");
}

export async function rotateJoinCodeAction(formData: FormData) {
  const userId = await requireUserId();
  await rotateJoinCode(String(formData.get("householdId") ?? ""), userId);
  revalidatePath("/settings/household");
}
