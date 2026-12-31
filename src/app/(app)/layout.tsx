import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { ToastProvider } from "@/components/toast-store";
import { Toast } from "@/components/toast";
import { LiveSync } from "@/components/live-sync";
import { ViewerProvider, type ViewerInfo } from "@/components/viewer-context";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";
import { getDb } from "@/db";
import { householdMembers } from "@/db/schema";
import { countActiveAlerts } from "@/lib/alerts";
import { liveNavCounts } from "@/lib/nav-counts";
import { appAccessRedirect } from "@/lib/access";

export default async function AppGroupLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  const household = session ? await getActiveHousehold(session.user.id) : null;
  const target = appAccessRedirect({ signedIn: Boolean(session), hasHousehold: Boolean(household) });
  if (target) redirect(target);
  if (!session || !household) redirect("/login");
  const [row] = await getDb().select({ n: count() }).from(householdMembers).where(eq(householdMembers.householdId, household.id));
  const [alertCount, navCounts] = await Promise.all([countActiveAlerts(household.id, session.user.id), liveNavCounts(household.id)]);
  const info: ViewerInfo = { householdName: household.name, memberCount: row?.n ?? 1, userName: session.user.name, role: household.role, alertCount, ...navCounts };
  return (
    <ViewerProvider value={info}>
      <ToastProvider>
        {children}
        <Toast />
        <LiveSync />
      </ToastProvider>
    </ViewerProvider>
  );
}
