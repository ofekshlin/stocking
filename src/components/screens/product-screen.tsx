"use client";

import { ArrowLeftRight, Minus, Plus, ShoppingCart, Snowflake } from "lucide-react";
import { SAMPLE_PRODUCTS, formatQuantity } from "@/lib/sample-data";
import { useDemoStore } from "@/components/demo-store";

export function ProductScreen({ id }: { id: string }) {
  const product = SAMPLE_PRODUCTS.find((p) => p.id === id);
  const { quantities, adjustQuantity, markUsed, showToast } = useDemoStore();

  if (!product) {
    return <div className="card">המוצר לא נמצא בנתוני הדוגמה.</div>;
  }
  const isMilk = product.id === "milk-3";
  const qty = quantities[product.id] ?? product.quantity;

  const hero = (
    <div className="card col" style={{ gap: 12 }}>
      <div className="row-between">
        <div className="row-center" style={{ gap: 12 }}>
          <div className="prod-thumb" style={{ width: 54, height: 54, fontSize: 30, borderRadius: 16 }} aria-hidden>{product.emoji}</div>
          <div>
            <div className="row-center" style={{ gap: 6 }}>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700 }}>{product.name}</span>
              {product.opened ? <span className="chip info">1 פתוח</span> : null}
            </div>
            <div className="fs12 sec" style={{ marginTop: 2 }}>{isMilk ? "מוצר אב: חלב · מוצרי חלב · מיקום: מקרר" : product.meta}</div>
          </div>
        </div>
        {isMilk ? <span className="chip warn not-phone">מינ׳: 2 קרטונים</span> : product.lowStock ? <span className="chip warn">מלאי נמוך</span> : null}
      </div>

      <div className="stats-grid">
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">במלאי כרגע</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>{formatQuantity(qty, product.unit)}</div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">תפוגה קרובה</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2, color: product.expiringSoon ? "var(--danger)" : undefined }}>
            {isMilk ? "בעוד יומיים" : product.chips[0]?.text ?? "—"}
          </div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">חנות ומחיר אחרון</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>{isMilk ? "₪6.90 · יוחננוף" : "—"}</div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">תוקף אחרי פתיחה</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>{isMilk ? "5 ימים" : "—"}</div>
        </div>
      </div>

      <div className="row-center" style={{ flexWrap: "wrap", gap: 7 }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={qty <= 0} onClick={() => markUsed(product.id)}><Minus size={14} strokeWidth={1.85} aria-hidden /> השתמשתי</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => { adjustQuantity(product.id, product.step); showToast("נוספה קנייה: " + product.name); }}><Plus size={14} strokeWidth={1.85} aria-hidden /> קניתי (+1)</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => showToast("העברה בין מיקומים תתווסף בהמשך")}><ArrowLeftRight size={14} strokeWidth={1.85} aria-hidden /> העבר מיקום</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => showToast(product.name + " נוסף לרשימת הקניות")}><ShoppingCart size={14} strokeWidth={1.85} aria-hidden /> הוסף לקניות</button>
        {isMilk ? <button type="button" className="btn btn-secondary btn-sm not-phone" onClick={() => showToast("הקפאה תתווסף בהמשך")}><Snowflake size={14} strokeWidth={1.85} aria-hidden /> הקפאה (לא מומלץ)</button> : null}
      </div>
    </div>
  );

  const batches = (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>אצוות וחבילות ({isMilk ? 2 : 1})</span><span className="fs12 muted">לפי תפוגה קרובה</span></div>
      {isMilk ? (
        <>
          <div className="list-row">
            <div style={{ flex: 1 }}>
              <div className="row-center" style={{ gap: 6 }}><span className="fw6 fs13">קרטון #1 · 1 ליטר</span><span className="chip info">פתוח</span></div>
              <div className="fs11 sec" style={{ marginTop: 2 }}>נפתח ב־21.12 · תוקף אחרי פתיחה עד 25.12 · מקרר</div>
            </div>
            <span className="chip danger">בעוד יומיים</span>
          </div>
          <div className="list-row">
            <div style={{ flex: 1 }}>
              <div className="row-center" style={{ gap: 6 }}><span className="fw6 fs13">קרטון #2 · 1 ליטר</span><span className="chip neutral">סגור</span></div>
              <div className="fs11 sec" style={{ marginTop: 2 }}>נקנה ב־20.12 (יוחננוף · ₪6.90) · עדיף לפני 02.01</div>
            </div>
            <span className="chip ok">בעוד 10 ימים</span>
          </div>
        </>
      ) : (
        <div className="list-row">
          <div style={{ flex: 1 }}>
            <div className="row-center" style={{ gap: 6 }}><span className="fw6 fs13">{formatQuantity(product.quantity, product.unit)}</span><span className={"chip " + (product.opened ? "info" : "neutral")}>{product.opened ? "פתוח" : "סגור"}</span></div>
            <div className="fs11 sec" style={{ marginTop: 2 }}>{product.meta}</div>
          </div>
          <span className={"chip " + (product.chips[0]?.tone ?? "neutral")}>{product.chips[0]?.text}</span>
        </div>
      )}
    </div>
  );

  const history = (
    <div className="card col not-phone-flex" style={{ gap: 9 }}>
      <div className="card-title"><span>יומן תנועות ומחירים</span><span className="fs12" style={{ color: "var(--primary-ink)" }}>{isMilk ? "ממוצע ₪7.10" : ""}</span></div>
      {isMilk ? (
        <>
          <div className="list-row" style={{ padding: "8px 11px" }}>
            <div style={{ flex: 1 }}><div className="fs13 fw6">פתיחת חבילה #1</div><div className="fs11 muted">21.12 · אופק</div></div>
            <button type="button" className="chip neutral" onClick={() => showToast("הפעולה בוטלה (הדגמה)")}>בטל</button>
          </div>
          <div className="list-row" style={{ padding: "8px 11px" }}>
            <div style={{ flex: 1 }}><div className="fs13 fw6">קנייה +2 קרטונים (חשבונית יוחננוף)</div><div className="fs11 muted">20.12 · ₪6.90 ליח׳</div></div>
            <span className="chip ok">+2</span>
          </div>
          <div className="list-row not-phone" style={{ padding: "8px 11px" }}>
            <div style={{ flex: 1 }}><div className="fs13 fw6">צריכה −1 קרטון (פקודה קולית)</div><div className="fs11 muted">18.12 · בת הזוג</div></div>
            <span className="chip warn">−1</span>
          </div>
        </>
      ) : (
        <div className="fs12 muted">אין תנועות להצגה בנתוני הדוגמה.</div>
      )}
    </div>
  );

  return (
    <>
      {hero}
      <div className="wide-split">
        {batches}
        {history}
      </div>
    </>
  );
}
