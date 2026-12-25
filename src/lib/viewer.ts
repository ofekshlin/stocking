import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { getActiveHousehold } from "./households";
import { ensureHouseholdDefaults } from "./catalog";

export type Viewer =
  | { mode: "demo" }
  | {
      mode: "live";
      userId: string;
      userName: string;
      household: { id: string; name: string; role: "admin" | "member" };
    };

/** Demo mode (sample data) when nobody is signed in; otherwise the signed-in user's active household. */
export async function getViewer(): Promise<Viewer> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { mode: "demo" };
  const household = await getActiveHousehold(session.user.id);
  if (!household) redirect("/onboarding");
  await ensureHouseholdDefaults(household.id);
  return {
    mode: "live",
    userId: session.user.id,
    userName: session.user.name,
    household: { id: household.id, name: household.name, role: household.role },
  };
}

/** For server actions: requires a signed-in user with an active household. */
export async function requireLiveViewer(): Promise<Extract<Viewer, { mode: "live" }>> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const household = await getActiveHousehold(session.user.id);
  if (!household) redirect("/onboarding");
  await ensureHouseholdDefaults(household.id);
  return {
    mode: "live",
    userId: session.user.id,
    userName: session.user.name,
    household: { id: household.id, name: household.name, role: household.role },
  };
}
