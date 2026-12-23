"use client";

import { useState } from "react";
import { Battery, Calendar, Check, ChevronLeft, RefreshCw, Wrench } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";

const TABS = [
  { label: "הכל", Icon: null },
  { label: "מטלות חוזרות (4)", Icon: RefreshCw },
  { label: "משימות (3)", Icon: Check },
  { label: "ציוד ומכשירים (6)", Icon: Wrench },
  { label: "סוללות (5)", Icon: Battery },
  { label: "לוח שנה", Icon: Calendar, notPhone: true },
];

export function HouseholdScreen() {
  const [tab, setTab] = useState(0);
  const [filterDone, setFilterDone] = useState(false);
  const [taskDone, setTaskDone] = useState(false);
  const { showToast } = useDemoStore();
  const { query } = useSearch();
  const q = query.trim();
  const m = (text: string) => !q || text.includes(q);

  const showChores = tab === 0 || tab === 1 || tab === 2;
  const showEquip = tab === 0 || tab === 3 || tab === 4;
  const showCal = tab === 0 || tab === 5;

  const chores = (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>מטלות חוזרות ומשימות</span><span className="chip warn">{filterDone ? 1 : 2} השבוע</span></div>
      {tab !== 2 && m("החלפת פילטר מים") ? (
        <div className="list-row">
          <div className="kpi-icon" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}><RefreshCw size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">החלפת פילטר מים (תמי 4)</div><div className="fs11 muted">{filterDone ? "כל 6 חודשים · הבא ב־27.06 · אופק" : "כל 6 חודשים · מיועד ל־27.12 · אופק"}</div></div>
          {filterDone ? <span className="chip ok">בוצע</span> : (
            <button type="button" className="btn btn-soft btn-sm" onClick={() => { setFilterDone(true); showToast("המטלה סומנה כבוצעה", () => setFilterDone(false)); }}>בוצע ✓</button>
          )}
        </div>
      ) : null}
      {tab !== 2 && m("ניקוי אבנית") ? (
        <div className="list-row">
          <div className="kpi-icon" style={{ background: "var(--primary-soft)", color: "var(--primary-ink)" }}><RefreshCw size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">ניקוי אבנית במכונת קפה</div><div className="fs11 muted">כל חודש · הבא ב־05.01 · בת הזוג</div></div>
          <span className="chip ok">בזמן</span>
        </div>
      ) : null}
      {tab !== 1 && m("נורות") ? (
        <div className={"list-row" + (taskDone ? " row-done" : "")}>
          <button type="button" role="checkbox" aria-checked={taskDone} aria-label="להזמין נורות לד למטבח" className={"checkbox" + (taskDone ? " checked" : "")} onClick={() => setTaskDone((v) => !v)}>
            {taskDone ? <Check size={13} strokeWidth={2.2} aria-hidden /> : null}
          </button>
          <div style={{ flex: 1 }}><div className="fs13 fw6">להזמין נורות לד למטבח</div><div className="fs11 muted">משימה · תחזוקה · עד יום שישי</div></div>
          <span className="chip neutral">משימה</span>
        </div>
      ) : null}
    </div>
  );

  const equip = (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>ציוד, מכשירים וסוללות</span><span className="fs12 muted">כולל Stayed at Home</span></div>
      {tab !== 4 && m("מכונת קפה") ? (
        <button type="button" className="list-row clickable" style={{ textAlign: "start", width: "100%" }} onClick={() => showToast("כרטיס מכשיר ייפתח בהמשך")}>
          <div className="kpi-icon" style={{ background: "var(--info-soft)", color: "var(--info)" }}><Wrench size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">מכונת קפה Breville Barista</div><div className="fs11 muted">מטבח · הוראות שימוש + אחריות מצורפות</div></div>
          <ChevronLeft size={15} strokeWidth={1.85} aria-hidden />
        </button>
      ) : null}
      {tab !== 3 && m("שלט מזגן") ? (
        <div className="list-row">
          <div className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}><Battery size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">שלט מזגן סלון (AA × 2)</div><div className="fs11 muted">נטען לפני 45 יום · טעינה מומלצת בעוד שבוע</div></div>
          <span className="chip warn">טעינה בקרוב</span>
        </div>
      ) : null}
      {tab !== 3 && m("גלאי עשן") ? (
        <div className="list-row not-phone">
          <div className="kpi-icon" style={{ background: "var(--ok-soft)", color: "var(--ok)" }}><Battery size={16} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">גלאי עשן מסדרון (9V)</div><div className="fs11 muted">הוחלף ב־10.09 · תקין לעוד 8 חודשים</div></div>
          <span className="chip ok">תקין</span>
        </div>
      ) : null}
    </div>
  );

  const cal = (
    <div className={"card col" + (tab === 5 ? " force-show" : " not-phone-flex")} style={{ gap: 8, padding: "12px 15px" }}>
      <div className="card-title"><span>לוח שנה ביתי · דצמבר 2026</span><span className="chip primary">טבת תשפ״ז</span></div>
      <div className="grid-4 cal-grid" style={{ gap: 8 }}>
        <div style={{ background: "var(--danger-soft)", borderRadius: 10, padding: "8px 10px" }}><div className="fs11 fw7" style={{ color: "var(--danger)" }}>25.12 · שישי</div><div className="fs12 fw6">תפוגת חלב 3%</div></div>
        <div style={{ background: "var(--warn-soft)", borderRadius: 10, padding: "8px 10px" }}><div className="fs11 fw7" style={{ color: "var(--warn)" }}>27.12 · ראשון</div><div className="fs12 fw6">פילטר מים</div></div>
        <div style={{ background: "var(--info-soft)", borderRadius: 10, padding: "8px 10px" }}><div className="fs11 fw7" style={{ color: "var(--info)" }}>30.12 · רביעי</div><div className="fs12 fw6">טעינת סוללות</div></div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 10, padding: "8px 10px" }}><div className="fs11 muted">02.01 · שבת</div><div className="fs12 fw6">רענון מלאי חודשי</div></div>
      </div>
    </div>
  );

  return (
    <>
      <div className="pills-row" role="tablist">
        {TABS.map((t, i) => (
          <button key={t.label} type="button" role="tab" aria-selected={tab === i} className={"pill" + (tab === i ? " active" : "") + (t.notPhone ? " not-phone" : "")} onClick={() => setTab(i)}>
            {t.Icon ? <t.Icon size={13} strokeWidth={1.85} aria-hidden /> : null} {t.label}
          </button>
        ))}
      </div>
      {showChores || showEquip ? (
        <div className="wide-split">
          {showChores ? chores : null}
          {showEquip ? equip : null}
        </div>
      ) : null}
      {showCal ? cal : null}
    </>
  );
}
