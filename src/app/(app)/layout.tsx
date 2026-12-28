import type { ReactNode } from "react";
import { headers } from "next/headers";
import { count, eq } from "drizzle-orm";
import { DemoStoreProvider } from "@/components/demo-store";
import { Toast } from "@/components/toast";
import { LiveSync } from "@/components/live-sync";
import { ViewerProvider, type ViewerInfo } from "@/components/viewer-context";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";
import { getDb } from "@/db";
import { householdMembers } from "@/db/schema";
import { SAMPLE_HOUSEHOLD, SAMPLE_USER } from "@/lib/sample-data";
import { countActiveAlerts } from "@/lib/alerts";
import { DEMO_ALERTS } from "@/lib/demo-alerts";
import { demoNavCounts, liveNavCounts } from "@/lib/nav-counts";

export default async function AppGroupLayout({ children }: { children: ReactNode }) {
  let info: ViewerInfo = { demo: true, householdName: SAMPLE_HOUSEHOLD.name, memberCount: SAMPLE_HOUSEHOLD.members, userName: SAMPLE_USER.name, role: "admin", alertCount: DEMO_ALERTS.length, ...demoNavCounts() };
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) {
    const household = await getActiveHousehold(session.user.id);
    if (household) {
      const [row] = await getDb().select({ n: count() }).from(householdMembers).where(eq(householdMembers.householdId, household.id));
      const [alertCount, navCounts] = await Promise.all([countActiveAlerts(household.id, session.user.id), liveNavCounts(household.id)]);
      info = { demo: false, householdName: household.name, memberCount: row?.n ?? 1, userName: session.user.name, role: household.role, alertCount, ...navCounts };
    }
  }
  return (
    <ViewerProvider value={info}>
      <DemoStoreProvider>
        {children}
        <Toast />
        {info.demo ? null : <LiveSync />}
      </DemoStoreProvider>
    </ViewerProvider>
  );
}
