import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { SettingsScreen } from "@/components/screens/settings-screen";
import { RenameHouseholdForm } from "@/components/household/rename-household-form";
import { auth } from "@/lib/auth";
import { getActiveHousehold } from "@/lib/households";

export const metadata: Metadata = { title: "הגדרות הבית" };

export default async function SettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const active = session ? await getActiveHousehold(session.user.id) : null;

  const householdManagement = active ? (
    <div className="col" style={{ gap: 10 }}>
      {active.role === "admin" ? <RenameHouseholdForm key={active.id} householdId={active.id} name={active.name} /> : null}
      <Link href="/settings/household" className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}>
        ניהול הבית ובני הבית
      </Link>
    </div>
  ) : null;

  return (
    <AppShell title="הגדרות הבית" subtitle="ניהול משפחה והזמנות, תצוגה בהירה/כהה, פלטת צבעים, גודל גופן וגיבוי נתונים" showSearch={false}>
      <SettingsScreen householdManagement={householdManagement} />
    </AppShell>
  );
}
