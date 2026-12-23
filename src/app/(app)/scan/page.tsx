import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ScanScreen } from "@/components/screens/scan-screen";
import { LiveScanScreen } from "@/components/scan/live-scan-screen";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "סריקה והזנה מהירה" };

export default async function ScanPage() {
  const viewer = await getViewer();
  return (
    <AppShell title="סריקה והזנה מהירה" subtitle="ברקוד ישראלי, חשבונית AI, קבלה דיגיטלית או פקודה קולית" showSearch={false}>
      {viewer.mode === "demo" ? <ScanScreen /> : <LiveScanScreen />}
    </AppShell>
  );
}
