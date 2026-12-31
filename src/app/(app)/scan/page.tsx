import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { LiveScanScreen } from "@/components/scan/live-scan-screen";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "סריקה והזנה מהירה" };

export default async function ScanPage() {
  await getViewer();
  return (
    <AppShell title="סריקה והזנה מהירה" subtitle="ברקוד ישראלי, חשבונית AI, קבלה דיגיטלית או פקודה קולית" showSearch={false}>
      <LiveScanScreen />
    </AppShell>
  );
}
