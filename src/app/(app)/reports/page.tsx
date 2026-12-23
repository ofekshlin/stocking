import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { getViewer } from "@/lib/viewer";
import { PERIOD_LABELS, spendingReport, wasteReport, type ReportPeriod } from "@/lib/reports";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "דוחות וחיסכון" };

const PERIODS = Object.keys(PERIOD_LABELS) as ReportPeriod[];

function Bars({ rows, color = "var(--primary)" }: { rows: { label: string; value: number; text: string }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="col" style={{ gap: 6 }}>
      {rows.map((r) => (
        <div key={r.label} className="row-center fs12" style={{ gap: 8 }}>
          <span style={{ flex: "0 0 84px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div className="prog-track" style={{ flex: 1 }}><div className="prog-fill" style={{ width: (r.value / max) * 100 + "%", background: color }} /></div>
          <span className="fw6" style={{ flex: "0 0 auto", minWidth: 48, textAlign: "end" }}>{r.text}</span>
        </div>
      ))}
      {!rows.length ? <div className="fs12 muted">אין נתונים בתקופה הזו.</div> : null}
    </div>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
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
        <div className="fs12 muted">דוחות מלאים זמינים אחרי התחברות.</div>
      </AppShell>
    );
  }
  const sp = await searchParams;
  const period: ReportPeriod = PERIODS.includes(sp.period as ReportPeriod) ? (sp.period as ReportPeriod) : "month";
  const hid = viewer.household.id;
  const [waste, spend] = await Promise.all([wasteReport(hid, period), spendingReport(hid, period)]);
  const maxMonth = Math.max(1, ...spend.byMonth.map((m) => m.spent));

  return (
    <AppShell title="דוחות וחיסכון" subtitle={viewer.household.name + " · בזבוז, חיסכון, הוצאות ודפוסי צריכה"} showSearch={false}>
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
          <div className="fs13 fw7" style={{ color: "var(--primary-ink)" }}>כמה חסכנו · {PERIOD_LABELS[period]}</div>
          <span className="chip ok">{formatPrice(waste.savedValue)}</span>
        </div>
        <div className="fs12 sec">
          {waste.usedRate === null
            ? "עדיין אין רישומי צריכה או זריקה בתקופה הזו."
            : waste.usedRate + "% ממה שיצא מהמלאי נוצל · נזרקו " + waste.discardedQty + " בשווי " + formatPrice(waste.discardedValue)}
        </div>
        <div className="prog-track"><div className="prog-fill" style={{ width: (waste.usedRate ?? 0) + "%" }} /></div>
        <div className="fs11 muted">החיסכון הוא השווי המשוער של מה שנצרך (לפי מחיר החבילה או המחיר הממוצע), לעומת מה שנזרק.</div>
      </div>

      <div className="wide-split">
        <div className="col" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>פריטים שנזרקו</span><span className="chip danger">{waste.discardedItems.length}</span></div>
            {waste.discardedItems.map((i) => (
              <div key={i.productId} className="list-row" style={{ padding: "8px 11px" }}>
                <span style={{ fontSize: 18 }} aria-hidden>{i.emoji || "🗑️"}</span>
                <div style={{ flex: 1 }}><div className="fs13 fw6">{i.name}</div><div className="fs11 muted">{i.quantity} · {i.count} זריקות</div></div>
                <span className="chip danger">{formatPrice(i.value)}</span>
              </div>
            ))}
            {!waste.discardedItems.length ? <div className="fs12 muted">לא נזרק כלום בתקופה הזו 🎉</div> : null}
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>טבלת מובילים משפחתית</span></div>
            {waste.leaderboard.map((p, idx) => (
              <div key={p.userId} className="list-row" style={{ padding: "8px 11px" }}>
                <span className="chip primary">{idx + 1}</span>
                <div style={{ flex: 1 }}><div className="fs13 fw6">{p.name}</div><div className="fs11 muted">{p.consumed} צריכות · {p.discarded} זריקות · נוצל בשווי {formatPrice(p.savedValue)}</div></div>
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
          <div className="card col" style={{ gap: 10 }}>
            <div className="card-title"><span>הוצאות · {PERIOD_LABELS[period]}</span><span className="chip primary">{formatPrice(spend.totalSpent)}</span></div>
            <div className="fs11 muted">{spend.purchases} קניות נרשמו</div>
            <div className="row-center" style={{ gap: 6, alignItems: "flex-end", height: 120 }} role="img" aria-label="הוצאות לפי חודש">
              {spend.byMonth.map((m) => (
                <div key={m.key} className="col" style={{ flex: 1, alignItems: "center", gap: 4, minWidth: 0 }}>
                  <span className="fs11 muted">{m.spent ? Math.round(m.spent) : ""}</span>
                  <div style={{ width: "70%", height: Math.max(3, (m.spent / maxMonth) * 80), background: "var(--primary)", borderRadius: 6, opacity: m.spent ? 1 : 0.25 }} />
                  <span className="fs11 muted">{m.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="stats-row" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">ערך המלאי הנוכחי</div><div className="fw7" style={{ fontSize: 20 }}>{formatPrice(spend.stockValue)}</div></div>
            <div className="card col" style={{ gap: 2, padding: 12 }}><div className="fs11 muted">מוצרים במלאי</div><div className="fw7" style={{ fontSize: 20 }}>{spend.stockItems}</div></div>
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>הוצאות לפי חנות</span></div>
            <Bars rows={spend.byStore.map((s) => ({ label: s.name, value: s.spent, text: formatPrice(s.spent) }))} />
          </div>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>הוצאות לפי קטגוריה</span></div>
            <Bars rows={spend.byCategory.map((s) => ({ label: s.name, value: s.spent, text: formatPrice(s.spent) }))} color="var(--accent)" />
          </div>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>הקניות היקרות ביותר</span></div>
            {spend.topPurchased.map((t) => (
              <div key={t.productId} className="row-between fs12">
                <span>{t.emoji || "🛒"} {t.name} <span className="muted">· {t.quantity}</span></span>
                <span className="fw6">{formatPrice(t.spent)}</span>
              </div>
            ))}
            {!spend.topPurchased.length ? <div className="fs12 muted">אין קניות בתקופה הזו.</div> : null}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
