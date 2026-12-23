"use client";

import { useState } from "react";
import { Camera, Check, ChevronLeft, Link as LinkIcon, Mic, Plus, Receipt, ScanLine, Upload } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";

type Mode = "barcode" | "receipt-ai" | "receipt-link" | "voice";

const MODES: { id: Mode; label: string; Icon: typeof ScanLine }[] = [
  { id: "barcode", label: "ברקוד", Icon: ScanLine },
  { id: "receipt-ai", label: "חשבונית AI", Icon: Receipt },
  { id: "receipt-link", label: "קבלה מקישור", Icon: LinkIcon },
  { id: "voice", label: "פקודה קולית", Icon: Mic },
];

export function ScanScreen() {
  const [mode, setMode] = useState<Mode>("barcode");
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const { showToast } = useDemoStore();

  const modes = (
    <div className="pills-row" role="tablist" aria-label="דרך הזנה">
      {MODES.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={mode === id} className={"pill" + (mode === id ? " active" : "")} onClick={() => setMode(id)}>
          <Icon size={14} strokeWidth={1.85} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );

  const viewfinder = (
    <div className="viewfinder scan-viewfinder">
      <div style={{ position: "absolute", top: 12, insetInline: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className="chip" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }}><Camera size={13} strokeWidth={1.85} aria-hidden /> מצלמה אחורית</span>
        <span className="chip" style={{ background: "rgba(52,211,153,0.2)", color: "#6EE7B7" }}>מאגר ברקודים ישראלי · 21,300+</span>
      </div>
      <div className="vf-frame">
        <span className="vf-corner vf-tl" /><span className="vf-corner vf-tr" />
        <span className="vf-corner vf-bl" /><span className="vf-corner vf-br" />
        <div className="vf-laser" />
      </div>
      <div className="fs12" style={{ color: "rgba(255,255,255,0.78)", marginTop: 14 }}>כוונו את הברקוד לתוך המסגרת</div>
      <div className="row-center" style={{ marginTop: 12, gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        <button type="button" className="btn btn-sm" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }} onClick={() => showToast("בחירה מגלריה תתווסף עם סריקת החשבוניות")}>
          <Upload size={14} strokeWidth={1.85} aria-hidden /> בחירה מגלריה / PDF
        </button>
        <button type="button" className="btn btn-sm" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }} onClick={() => setManual((v) => !v)} aria-expanded={manual}>
          הקלדת ברקוד ידנית
        </button>
      </div>
      {manual ? (
        <form
          className="row-center"
          style={{ marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            showToast(code.trim() === "7290000066318" || code.trim() ? "ברקוד " + code.trim() + " · זוהה: שמן זית יד מרדכי (הדגמה)" : "הקלידו ברקוד");
          }}
        >
          <input className="input" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="7290000066318" aria-label="ברקוד" style={{ width: 170, padding: "6px 10px" }} />
          <button type="submit" className="btn btn-primary btn-sm">חיפוש</button>
        </form>
      ) : null}
    </div>
  );

  const matched = (
    <div className="card col" style={{ gap: 10, borderColor: "var(--primary)" }}>
      <div className="row-between">
        <span className="chip ok"><Check size={12} strokeWidth={2} aria-hidden /> זוהה במאגר יוחננוף</span>
        <span className="fs11 muted">7290000066318</span>
      </div>
      <div className="row-center" style={{ gap: 11 }}>
        <div className="prod-thumb" style={{ width: 46, height: 46, fontSize: 24 }} aria-hidden>🫒</div>
        <div style={{ flex: 1 }}>
          <div className="fw7 fs14">שמן זית כתית מעולה יד מרדכי</div>
          <div className="fs12 sec">750 מ״ל · מזווה · תוקף ברירת מחדל: 12 חודשים</div>
        </div>
      </div>
      <div className="row-between" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => showToast("שמן זית יד מרדכי נוסף למלאי (+1) (הדגמה)")}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוסף למלאי (+1)</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => showToast("נרשמה צריכה של שמן זית (הדגמה)")}>הורד (צריכה)</button>
      </div>
    </div>
  );

  const others = [
    { Icon: Receipt, bg: "var(--accent-soft)", fg: "var(--accent-ink)", title: "סריקת חשבונית עם AI", sub: "צילום, JPG, PNG או PDF — עם מסך אישור לפני שמירה", mode: "receipt-ai" as Mode },
    { Icon: LinkIcon, bg: "var(--info-soft)", fg: "var(--info)", title: "הדבקת קישור לקבלה דיגיטלית", sub: "רמי לוי, יוחננוף, דבאח ועוד", mode: "receipt-link" as Mode },
    { Icon: Mic, bg: "var(--primary-soft)", fg: "var(--primary-ink)", title: "פקודה בעברית בקול או בטקסט", sub: "״השתמשתי ב־2 ביצים״ · ״קניתי חלב עד יום שלישי״", mode: "voice" as Mode },
  ];

  const otherModes = (
    <div className="card col not-phone-flex" style={{ gap: 9 }}>
      <div className="card-title"><span>דרכי הזנה מהירות נוספות</span></div>
      {others.map(({ Icon, bg, fg, title, sub, mode: m }) => (
        <button type="button" className="list-row clickable" style={{ padding: "9px 11px", textAlign: "start", width: "100%" }} key={title} onClick={() => setMode(m)}>
          <div className="kpi-icon" style={{ background: bg, color: fg }}><Icon size={17} strokeWidth={1.85} aria-hidden /></div>
          <div style={{ flex: 1 }}><div className="fs13 fw6">{title}</div><div className="fs11 muted">{sub}</div></div>
          <ChevronLeft size={16} strokeWidth={1.85} aria-hidden />
        </button>
      ))}
    </div>
  );

  const altPanel = mode !== "barcode" ? (
    <div className="card col" style={{ gap: 10 }}>
      {mode === "receipt-ai" ? (
        <>
          <div className="card-title"><span>סריקת חשבונית עם AI</span><span className="chip neutral">בקרוב</span></div>
          <div className="fs12 sec">צלמו חשבונית או העלו JPG, PNG או PDF. לפני השמירה יוצג מסך אישור של הפריטים שזוהו.</div>
          <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => showToast("סריקת חשבוניות תתווסף באבן הדרך של ברקודים וחשבוניות")}><Upload size={14} strokeWidth={1.85} /> העלאת חשבונית</button>
        </>
      ) : null}
      {mode === "receipt-link" ? (
        <>
          <div className="card-title"><span>קבלה דיגיטלית מקישור</span><span className="chip neutral">בקרוב</span></div>
          <label className="field">קישור לקבלה<input className="input" placeholder="https://..." inputMode="url" /></label>
          <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => showToast("ייבוא קבלה מקישור יתווסף בהמשך")}>ייבוא</button>
        </>
      ) : null}
      {mode === "voice" ? (
        <>
          <div className="card-title"><span>פקודה בעברית</span><span className="chip neutral">בקרוב</span></div>
          <label className="field">כתבו פקודה<input className="input" placeholder="״השתמשתי ב־2 ביצים״" /></label>
          <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => showToast("פקודות בעברית יתווספו בהמשך")}><Mic size={14} strokeWidth={1.85} /> ביצוע</button>
        </>
      ) : null}
    </div>
  ) : null;

  return (
    <>
      {modes}
      {mode === "barcode" ? (
        <>
          <div className="only-wide">
            <div className="wide-split">
              <div className="col" style={{ gap: 12 }}>{viewfinder}</div>
              <div className="col" style={{ gap: 12 }}>{matched}{otherModes}</div>
            </div>
          </div>
          <div className="not-wide col" style={{ gap: 10 }}>
            {viewfinder}
            {matched}
            {otherModes}
          </div>
        </>
      ) : (
        altPanel
      )}
    </>
  );
}
