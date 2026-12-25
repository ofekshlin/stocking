import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SettingsScreen } from "@/components/screens/settings-screen";

export const metadata: Metadata = { title: "הגדרות הבית" };

export default function SettingsPage() {
  return (
    <AppShell title="הגדרות הבית" subtitle="ניהול משפחה והזמנות, תצוגה בהירה/כהה, פלטת צבעים, גודל גופן וגיבוי נתונים" showSearch={false}>
      <SettingsScreen />
    </AppShell>
  );
}
