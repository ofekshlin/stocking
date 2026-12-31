import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { SettingsScreen } from "@/components/screens/settings-screen";
import { RenameHouseholdForm } from "@/components/household/rename-household-form";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { getActiveHousehold, listMembers } from "@/lib/households";

export const metadata: Metadata = { title: "הגדרות הבית" };

export default async function SettingsPage() {
  const viewer = await getViewer();
  const active = await getActiveHousehold(viewer.userId);
  if (!active) redirect("/onboarding");
  const members = await listMembers(active.id, viewer.userId);

  const householdManagement = active.role === "admin" ? <RenameHouseholdForm key={active.id} householdId={active.id} name={active.name} /> : null;

  return (
    <AppShell title="הגדרות הבית" subtitle="ניהול משפחה והזמנות, תצוגה בהירה/כהה, פלטת צבעים, גודל גופן וגיבוי נתונים" showSearch={false}>
      <SettingsScreen
        household={{
          name: active.name,
          joinCode: active.joinCode,
          members: members.map((m) => ({ userId: m.userId, name: m.nickname || m.name, role: m.role, isYou: m.userId === viewer.userId })),
        }}
        householdManagement={
          <div className="col" style={{ gap: 10 }}>
            {householdManagement}
            <Link href="/settings/household" className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}>
              ניהול הבית ובני הבית
            </Link>
          </div>
        }
      />
    </AppShell>
  );
}
