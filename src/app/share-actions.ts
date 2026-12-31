"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { PENDING_SHARE_COOKIE } from "@/lib/share-cookie";
import { auth } from "@/lib/auth";
import { switchHousehold } from "@/lib/households";

/** Clears the pending shared receipt link (after the draft was created, on cancel, or on sign-out). */
export async function clearPendingShareAction() {
  const jar = await cookies();
  jar.set(PENDING_SHARE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

/** Switches the household a shared receipt will be added to, keeping the pending link. */
export async function chooseShareHouseholdAction(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  try {
    await switchHousehold(session.user.id, String(formData.get("householdId") ?? ""));
  } catch {
    // Not a member or invalid id: keep the current household.
  }
  revalidatePath("/", "layout");
  redirect("/receipts?shared=1");
}
