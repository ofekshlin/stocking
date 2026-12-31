"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { auth, devLoginEnabled } from "@/lib/auth";
import { createHousehold, listUserHouseholds } from "@/lib/households";

const DEV_PASSWORD = "stocking-dev-only-password";

/** Signs in (creating if needed) a local development user. Disabled in production builds. */
export async function devSignInAction(formData: FormData) {
  if (!devLoginEnabled) redirect("/login");
  const which = String(formData.get("user") ?? "1") === "2" ? "2" : "1";
  const email = "dev" + which + "@stocking.local";
  const name = which === "2" ? "משתמש פיתוח 2" : "משתמש פיתוח";
  const h = await headers();
  try {
    await auth.api.signInEmail({ body: { email, password: DEV_PASSWORD }, headers: h });
  } catch {
    await auth.api.signUpEmail({ body: { email, password: DEV_PASSWORD, name }, headers: h });
  }
  // The session cookie was just set on the response, so look the user up by email.
  const [devUser] = await getDb().select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (devUser && which === "1" && !(await listUserHouseholds(devUser.id)).length) {
    await createHousehold(devUser.id, "הבית של הפיתוח");
  }
  const { hasPendingShare } = await import("@/lib/pending-share");
  const hasHousehold = Boolean(devUser && (await listUserHouseholds(devUser.id)).length);
  if (hasHousehold && (await hasPendingShare())) redirect("/receipts?shared=1");
  redirect(hasHousehold ? "/inventory" : "/onboarding");
}
