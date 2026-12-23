import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = { title: "מרכז התראות" };

const ALERTS = [
  { emoji: "🥛", title: "חלב תנובה 3% פג בעוד יומיים", sub: "פתוח · מקרר", chip: "תפוגה", tone: "danger" },
  { emoji: "🥛", title: "שמנת מתוקה 38% פגה בעוד 3 ימים", sub: "מקרר", chip: "תפוגה", tone: "warn" },
  { emoji: "🥚", title: "ביצים L מתחת לכמות המינימום", sub: "נותרו 4 · מינימום 6", chip: "מלאי נמוך", tone: "warn" },
  { emoji: "🔋", title: "שלט מזגן סלון · טעינה בקרוב", sub: "נטען לפני 45 יום", chip: "סוללות", tone: "accent" },
];

export default function NotificationsPage() {
  return (
    <AppShell title="מרכז התראות" subtitle="תפוגה, מלאי נמוך, מטלות וסוללות" showSearch={false}>
      <div className="card col" style={{ gap: 9 }}>
        {ALERTS.map((a) => (
          <div className="list-row" key={a.title}>
            <span style={{ fontSize: 19 }} aria-hidden>{a.emoji}</span>
            <div style={{ flex: 1 }}>
              <div className="fs13 fw6">{a.title}</div>
              <div className="fs11 muted">{a.sub}</div>
            </div>
            <span className={"chip " + a.tone}>{a.chip}</span>
          </div>
        ))}
      </div>
      <div className="fs12 muted">פעולות מהירות והתראות Push לטלפון יתווספו באבן הדרך של התראות ודוחות.</div>
    </AppShell>
  );
}
