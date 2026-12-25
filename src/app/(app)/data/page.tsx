import type { Metadata } from "next";
import Link from "next/link";
import { Archive } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NotionImport } from "@/components/data/notion-import";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "נתונים: ייבוא, גיבוי וייצוא" };

export default async function DataPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="נתונים" subtitle="ייבוא, גיבוי וייצוא" showSearch={false}>
        <div className="card fs12 muted">ייבוא, גיבוי וייצוא זמינים אחרי התחברות. <Link href="/login" style={{ color: "var(--primary-ink)" }}>התחברות</Link></div>
      </AppShell>
    );
  }
  return (
    <AppShell title="נתונים" subtitle={viewer.household.name + " · ייבוא מ־Notion, גיבוי וייצוא"} showSearch={false}>
      <div className="wide-split">
        <NotionImport />
        <div className="card col" style={{ gap: 10 }}>
          <div className="card-title"><span>גיבוי וייצוא</span><Archive size={16} strokeWidth={1.85} aria-hidden /></div>
          <div className="fs12 sec">הגיבוי המלא כולל את כל נתוני הבית: מלאי, קטלוג, קניות, מתכונים, משק הבית, שדות ורשימות מותאמים. קובצי CSV נפתחים ב־Excel או ב־Google Sheets.</div>
          <a href="/api/backup?format=json" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} download>הורדת גיבוי מלא (JSON)</a>
          <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
            <a href="/api/backup?format=inventory" className="btn btn-secondary btn-sm" download>מלאי (CSV)</a>
            <a href="/api/backup?format=shopping" className="btn btn-secondary btn-sm" download>רשימות קניות (CSV)</a>
            <a href="/api/backup?format=movements" className="btn btn-secondary btn-sm" download>יומן תנועות (CSV)</a>
          </div>
          <div className="fs11 muted">ייצוא נתוני החשבון האישי נמצא בהגדרות החשבון.</div>
        </div>
      </div>
    </AppShell>
  );
}
