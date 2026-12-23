import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { HouseholdScreen } from "@/components/screens/household-screen";

export const metadata: Metadata = { title: "משק הבית" };

export default function HouseholdPage() {
  return (
    <AppShell title="ניהול משק הבית" subtitle="מטלות חוזרות, משימות, ציוד ומכשירים, סוללות ולוח שנה ביתי" searchPlaceholder="חיפוש מטלה, מכשיר או סוללה...">
      <HouseholdScreen />
    </AppShell>
  );
}
