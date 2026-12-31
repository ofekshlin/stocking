import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { getActiveHousehold } from "./households";
import { ensureHouseholdDefaults } from "./catalog";
import { appAccessRedirect } from "./access";

export interface Viewer {
  userId: string;
  userName: string;
  household: { id: string; name: string; role: "admin" | "member" };
}

/** The signed-in user's active household. Signed-out visitors are sent to /login; users without a household go to /onboarding. */
export async function getViewer(): Promise<Viewer> {
  const session = await auth.api.getSession({ headers: await headers() });
  const household = session ? await getActiveHousehold(session.user.id) : null;
  const target = appAccessRedirect({ signedIn: Boolean(session), hasHousehold: Boolean(household) });
  if (target) redirect(target);
  if (!session || !household) redirect("/login");
  await ensureHouseholdDefaults(household.id);
  return {
    userId: session.user.id,
    userName: session.user.name,
    household: { id: household.id, name: household.name, role: household.role },
  };
}

/** For server actions: requires a signed-in user with an active household. */
export const requireLiveViewer = getViewer;
