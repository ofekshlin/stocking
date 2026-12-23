import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = { title: "דוחות וחיסכון" };

export default function ReportsPage() {
  return (
    <AppShell title="דוחות וחיסכון" subtitle="בזבוז, חיסכון והוצאות" showSearch={false}>
      <div className="card col" style={{ gap: 8, background: "var(--primary-soft)" }}>
        <div className="row-between">
          <div className="fs13 fw7" style={{ color: "var(--primary-ink)" }}>חסכנו החודש</div>
          <span className="chip ok">₪240</span>
        </div>
        <div className="fs12 sec">94% מהמוצרים נוצלו לפני תפוגה · רק פריט 1 נזרק</div>
        <div className="prog-track"><div className="prog-fill" style={{ width: "94%" }} /></div>
      </div>
      <div className="fs12 muted">דוחות מלאים יתווספו באבן הדרך של התראות, דוחות ונתונים.</div>
    </AppShell>
  );
}
