"use client";

import { useMemo, useState } from "react";
import { Check, ShoppingCart, Sparkles } from "lucide-react";
import { SAMPLE_SHOPPING } from "@/lib/sample-data";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";

const LISTS = [
  { id: "weekly", name: "קנייה שבועית", count: 9 },
  { id: "pharm", name: "פארם ומחסן", count: 3 },
];

export function ShoppingScreen() {
  const [list, setList] = useState("weekly");
  const [shoppingMode, setShoppingMode] = useState(false);
  const { checked, toggleChecked, showToast } = useDemoStore();
  const { query } = useSearch();

  const departments = useMemo(() => {
    const q = query.trim();
    if (list !== "weekly") return [];
    return SAMPLE_SHOPPING.map((d) => ({ ...d, items: d.items.filter((i) => !q || i.name.includes(q)) })).filter((d) => d.items.length);
  }, [list, query]);

  const allItems = SAMPLE_SHOPPING.flatMap((d) => d.items);
  const doneCount = allItems.filter((i) => checked[i.id]).length;
  const total = 9;
  const collected = doneCount; // sample list shows 1 / 9 initially

  const header = (
    <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
      <div className="pills-row">
        {LISTS.map((l) => (
          <button key={l.id} type="button" className={"pill" + (list === l.id ? " active" : "")} onClick={() => setList(l.id)}>
            {l.name} ({l.count})
          </button>
        ))}
        <button type="button" className="pill not-phone" onClick={() => showToast("יצירת רשימה חדשה תתווסף בהמשך")}>+ רשימה חדשה</button>
      </div>
      <div className="row-center" style={{ gap: 7 }}>
        <button type="button" className={"btn btn-sm " + (shoppingMode ? "btn-accent" : "btn-primary")} aria-pressed={shoppingMode} onClick={() => setShoppingMode((v) => !v)}>
          <ShoppingCart size={14} strokeWidth={1.85} aria-hidden /> {shoppingMode ? "יציאה ממצב קניות" : "מצב קניות בסופר"}
        </button>
        <button type="button" className="btn btn-soft btn-sm not-phone" onClick={() => showToast("מילוי אוטומטי: 3 פריטים כבר ברשימה")}>
          <Sparkles size={14} strokeWidth={1.85} aria-hidden /> מילוי אוטומטי
        </button>
      </div>
    </div>
  );

  const banner = (
    <div className="alert-banner primary not-phone">
      <div className="row-center">
        <span style={{ color: "var(--primary-ink)" }}><Sparkles size={17} strokeWidth={1.85} aria-hidden /></span>
        <div style={{ fontSize: 12.5 }}><strong style={{ color: "var(--primary-ink)" }}>מילוי חכם:</strong> 3 פריטים נוספו אוטומטית (2 ממלאי נמוך · 1 ממתכון שקשוקה)</div>
      </div>
      <span className="chip primary">אופק + בת הזוג · חי</span>
    </div>
  );

  const summary = (
    <div className="card col not-phone-flex" style={{ gap: 10 }}>
      <div className="card-title"><span>סיכום קנייה</span><span className="chip ok">{collected} / {total} נאספו</span></div>
      <div className="prog-track"><div className="prog-fill" style={{ width: Math.round((collected / total) * 100) + "%" }} /></div>
      <div className="row-between fs13"><span className="sec">הערכת עלות (לפי היסטוריה)</span><span className="fw7">~₪164</span></div>
      <div className="row-between fs13"><span className="sec">סופר מועדף</span><span className="fw6">יוחננוף</span></div>
      <div className="divider" />
      <div className="fs12 sec">בסיום הקנייה כל הפריטים שסומנו יעברו אוטומטית למלאי לפי מיקום ברירת מחדל ותוקף קטגוריה.</div>
      <button type="button" className="btn btn-primary" style={{ width: "100%" }} onClick={() => showToast(collected ? "הפריטים שנאספו יועברו למלאי (הדגמה)" : "לא סומנו פריטים")}>
        <Check size={16} strokeWidth={1.85} aria-hidden /> סיים קנייה והעבר למלאי
      </button>
    </div>
  );

  const deptCards = departments.map((d) => {
    const items = shoppingMode ? [...d.items].sort((a, b) => Number(Boolean(checked[a.id])) - Number(Boolean(checked[b.id]))) : d.items;
    return (
      <div className="card col" style={{ gap: 8 }} key={d.id}>
        <div className="card-title"><span>{d.title}</span><span className="fs12 muted">{d.items.length} פריטים</span></div>
        {items.map((i) => {
          const done = Boolean(checked[i.id]);
          return (
            <div className={"list-row" + (done ? " row-done" : "") + (i.hideOnPhone ? " not-phone" : "")} key={i.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={i.name}
                className={"checkbox" + (done ? " checked" : "")}
                onClick={() => toggleChecked(i.id)}
              >
                {done ? <Check size={13} strokeWidth={2.2} aria-hidden /> : null}
              </button>
              <div style={{ flex: 1 }}>
                <div className="fs13 fw6">{i.name}</div>
                <div className="fs11 muted">{i.meta}</div>
              </div>
              <span className={"chip " + (done ? "ok" : i.chip.tone)}>{done ? "נאסף" : i.chip.text}</span>
            </div>
          );
        })}
      </div>
    );
  });

  return (
    <>
      {header}
      {banner}
      {departments.length === 0 ? <div className="card fs13 sec">הרשימה ״פארם ומחסן״ תוצג כאן כשהנתונים יחוברו.</div> : null}
      <div className="wide-split main">
        <div className="col" style={{ gap: 12 }}>{deptCards}</div>
        {summary}
      </div>
    </>
  );
}
