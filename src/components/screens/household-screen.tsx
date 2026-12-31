"use client";

import { useState } from "react";
import { Battery, ChevronLeft, Wrench } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";

const TABS = [
  { label: "הכל", Icon: null },
  { label: "ציוד ומכשירים (6)", Icon: Wrench },
  { label: "סוללות (5)", Icon: Battery },
];

// Demo equipment screen: household equipment and devices, and battery tracking.
export function HouseholdScreen() {
  const [tab, setTab] = useState(0);
  const { showToast } = useDemoStore();
  const { query } = useSearch();
  const q = query.trim();
  const m = (text: string) => !q || text.includes(q);

  const equip = (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>ציוד, מכשירים וסוללות</span><span className="fs12 muted">כולל Stayed at Home</span></div>
      {tab !== 2 && m("מכונת קפה") ? (
        <button type="button" className="list-row clickable" style={{ textAlign: "start", width: "100%" }} onClick={() => showToast("כרטיס מכשיר ייפתח בהמשך")}>
          <div className="kpi-icon" style={{ background: "var(--info-soft)", color: "var(--info)" }}><Wrench size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">מכונת קפה Breville Barista</div><div className="fs11 muted">מטבח · הוראות שימוש + אחריות מצורפות</div></div>
          <ChevronLeft size={15} strokeWidth={1.85} aria-hidden />
        </button>
      ) : null}
      {tab !== 1 && m("שלט מזגן") ? (
        <div className="list-row">
          <div className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}><Battery size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">שלט מזגן סלון (AA × 2)</div><div className="fs11 muted">נטען לפני 45 יום · טעינה מומלצת בעוד שבוע</div></div>
          <span className="chip warn">טעינה בקרוב</span>
        </div>
      ) : null}
      {tab !== 1 && m("גלאי עשן") ? (
        <div className="list-row not-phone">
          <div className="kpi-icon" style={{ background: "var(--ok-soft)", color: "var(--ok)" }}><Battery size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">גלאי עשן מסדרון (9V)</div><div className="fs11 muted">הוחלף ב־10.09 · תקין לעוד 8 חודשים</div></div>
          <span className="chip ok">תקין</span>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="pills-row" role="tablist">
        {TABS.map((t, i) => (
          <button key={t.label} type="button" role="tab" aria-selected={tab === i} className={"pill" + (tab === i ? " active" : "")} onClick={() => setTab(i)}>
            {t.Icon ? <t.Icon size={13} strokeWidth={1.85} aria-hidden /> : null} {t.label}
          </button>
        ))}
      </div>
      {equip}
    </>
  );
}
