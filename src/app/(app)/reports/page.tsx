import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { getViewer } from "@/lib/viewer";
import { PERIOD_LABELS, spendingReport, wasteReport, type ReportPeriod } from "@/lib/reports";

export const metadata: Metadata = { title: "דוחות" };

const PERIODS = Object.keys(PERIOD_LABELS) as ReportPeriod[];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="דוחות" subtitle="בזבוז ודפוסי צריכה" showSearch={false}>
        <div className="card col" style={{ gap: 8, background: "var(--primary-soft)" }}>
          <div className="fs13 fw7" style={{ color: "var(--primary-ink)" }}>ניצול המלאי החודש</div>
          <div className="fs12 sec">94% מהמוצרים נוצלו לפני תפוגה · רק פריט 1 נזרק</div>
          <div className="prog-track"><div className="prog-fill" style={{ width: "94%" }} /></div>
        </div>
        <div className="fs12 muted">דוחות מלאים זמינים אחרי התחברות.</div>
      </AppShell>
    );
  }
  const sp = await searchParams;
  const period: ReportPeriod = PERIODS.includes(sp.period as ReportPeriod) ? (sp.period as ReportPeriod) : "month";
  const hid = viewer.household.id;
  const [waste, spend] = await Promise.all([wasteReport(hid, period), spendingReport(hid, period)]);

  return (
    <AppShell title="דוחות" subtitle={viewer.household.name + " · בזבוז ודפוסי צריכה"} showSearch={false}>
      <div className="row-between" style={{ gap: 8, flexWrap: "wrap" }}>
        <div className="pills-row" role="tablist" aria-label="תקופה">
          {PERIODS.map((p) => (
            <Link key={p} href={"/reports?period=" + p} role="tab" aria-selected={p === period} className={"pill" + (p === period ? " active" : "")}>{PERIOD_LABELS[p]}</Link>
          ))}
        </div>
        <Link href="/data" className="btn btn-secondary btn-sm">ייבוא, גיבוי וייצוא</Link>
      </div>

      <div className="card col" style={{ gap: 8, background: "var(--primary-soft)" }}>
        <div className="row-between">
          <div className="fs13 fw7" style={{ color: "var(--primary-ink)" }}>ניצול המלאי · {PERIOD_LABELS[period]}</div>
          {waste.usedRate !== null ? <span className="chip ok">{waste.usedRate}%</span> : null}
        </div>
        <div className="fs12 sec">
          {waste.usedRate === null
            ? "עדיין אין רישומי צריכה או זריקה בתקופה הזו."
            : waste.usedRate + "% ממה שיצא מהמלאי נוצל · נזרקו " + waste.discardedQty}
        </div>
        <div className="prog-track"><div className="prog-fill" style={{ width: (waste.usedRate ?? 0) + "%" }} /></div>
      </div>

      <div className="wide-split">
        <div className="col" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>פריטים שנזרקו</span><span className="chip danger">{waste.discardedItems.length}</span></div>
            {waste.discardedItems.map((i) => (
              <div key={i.productId} className="list-row" style={{ padding: "8px 11px" }}>
                <span style={{ fontSize: 18 }} aria-hidden>{i.emoji || "🗑️"}</span>
                <div style={{ flex: 1 }}><div className="fs13 fw6">{i.name}</div><div className="fs11 muted">{i.quantity} · {i.count} זריקות</div></div>
              </div>
            ))}
            {!waste.discardedItems.length ? <div className="fs12 muted">לא נזרק כלום בתקופה הזו 🎉</div> : null}
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>טבלת מובילים משפחתית</span></div>
            {waste.leaderboard.map((p, idx) => (
              <div key={p.userId} className="list-row" style={{ padding: "8px 11px" }}>
                <span className="chip primary">{idx + 1}</span>
                <div style={{ flex: 1 }}><div className="fs13 fw6">{p.name}</div><div className="fs11 muted">{p.consumed} צריכות · {p.discarded} זריקות</div></div>
                <span className={"chip " + (p.score >= 80 ? "ok" : "warn")}>{p.score}%</span>
              </div>
            ))}
            {!waste.leaderboard.length ? <div className="fs12 muted">אין עדיין פעילות של בני הבית בתקופה הזו.</div> : null}
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>דפוסי צריכה · הכי נצרכים</span></div>
            {spend.topConsumed.map((t) => (
              <div key={t.productId} className="row-between fs12">
                <span>{t.emoji || "🍽️"} {t.name}</span>
                <span className="muted">{t.quantity} · {t.times} פעמים</span>
              </div>
            ))}
            {!spend.topConsumed.length ? <div className="fs12 muted">אין עדיין רישומי צריכה בתקופה הזו.</div> : null}
          </div>
        </div>

        <div className="col" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">מוצרים במלאי</div><div className="fw7" style={{ fontSize: 20 }}>{spend.stockItems}</div></div>
          <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">קניות שנרשמו · {PERIOD_LABELS[period]}</div><div className="fw7" style={{ fontSize: 20 }}>{spend.purchases}</div></div>
        </div>
      </div>
    </AppShell>
  );
}
