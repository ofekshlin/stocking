import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ScanScreen } from "@/components/screens/scan-screen";

export const metadata: Metadata = { title: "סריקה והזנה מהירה" };

export default function ScanPage() {
  return (
    <AppShell title="סריקה והזנה מהירה" subtitle="ברקוד ישראלי, חשבונית AI, קבלה דיגיטלית או פקודה קולית" showSearch={false}>
      <ScanScreen />
    </AppShell>
  );
}
