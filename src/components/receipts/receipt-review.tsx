"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import {
  addReceiptItemAction,
  appendReceiptTextAction,
  confirmReceiptAction,
  deleteReceiptItemAction,
  discardReceiptAction,
  updateReceiptHeaderAction,
  updateReceiptItemAction,
  type ReceiptActionResult,
} from "@/app/receipt-actions";
import { useDemoStore } from "@/components/demo-store";
import { DateField } from "@/components/ui/date-field";

export interface ReviewItem {
  id: string;
  rawName: string;
  barcode: string | null;
  quantity: number;
  price: number | null;
  productId: string | null;
  kind: "food" | "household";
  included: boolean;
  bestBefore: string | null;
  locationId: string | null;
  unitId: string | null;
}

export interface ReviewUnit {
  id: string;
  name: string;
  /** Weight or volume unit (ק״ג, גרם, ליטר, מ״ל). */
  measured: boolean;
}

export interface ReviewReceipt {
  id: string;
  status: string;
  storeName: string | null;
  purchasedOn: string | null;
  total: number | null;
  extraction: string;
  source: string;
  sourceUrl: string | null;
}

const EXTRACTION_LABEL: Record<string, string> = {
  "pdf-text": "נקרא מטקסט ה־PDF",
  html: "נקרא מדף הקבלה",
  "plain-text": "נקרא מטקסט",
  ai: "נקרא עם AI",
  manual: "הזנה ידנית",
};

export function ReceiptReview({
  receipt,
  items,
  products,
  locations,
  units,
  aiNotice,
}: {
  receipt: ReviewReceipt;
  items: ReviewItem[];
  products: { id: string; name: string; unitId: string | null }[];
  units: ReviewUnit[];
  locations: { id: string; name: string }[];
  aiNotice: boolean;
}) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const [confirmState, confirmAction, confirming] = useActionState<ReceiptActionResult | null, FormData>(confirmReceiptAction, null);
  const editable = receipt.status === "review" && !confirmState?.ok;

  const update = (itemId: string, data: Record<string, string>) => {
    const fd = new FormData();
    fd.set("itemId", itemId);
    for (const [k, v] of Object.entries(data)) fd.set(k, v);
    start(async () => {
      const r = await updateReceiptItemAction(fd);
      if (!r.ok) showToast(r.message);
    });
  };
  const call = (action: (fd: FormData) => Promise<ReceiptActionResult>, data: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) fd.set(k, v);
    start(async () => {
      const r = await action(fd);
      showToast(r.message);
    });
  };

  const includedFood = items.filter((i) => i.included && i.kind === "food").length;

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <Link href="/receipts" className="btn btn-secondary btn-sm">→ כל הקבלות</Link>
        <span className={"chip " + (receipt.status === "confirmed" || confirmState?.ok ? "ok" : "warn")}>
          {receipt.status === "confirmed" || confirmState?.ok ? "הקבלה אושרה" : "מסך אישור לפני הוספה למלאי"}
        </span>
      </div>

      {aiNotice && receipt.extraction === "manual" ? (
        <div className="alert-banner">
          <div className="fs12">
            <span className="chip warn" style={{ marginInlineEnd: 6 }}>קריאת AI ממתינה לספק</span>
            הקובץ הוא צילום או סריקה, ואין כרגע ספק AI לקריאת חשבוניות. הוסיפו את הפריטים ידנית או הדביקו את טקסט הקבלה למטה.
          </div>
        </div>
      ) : null}

      <form
        className="card form-grid"
        style={{ gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => showToast((await updateReceiptHeaderAction(fd)).message));
        }}
      >
        <input type="hidden" name="receiptId" value={receipt.id} />
        <div className="card-title">
          <span>פרטי הקבלה</span>
          <span className="chip neutral">{EXTRACTION_LABEL[receipt.extraction] ?? receipt.extraction}</span>
        </div>
        <div className="row-center" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label className="field" style={{ flex: "1 1 160px" }}>חנות<input className="input" name="storeName" defaultValue={receipt.storeName ?? ""} disabled={!editable} /></label>
          <label className="field" style={{ flex: "1 1 140px" }}>תאריך קנייה<DateField name="purchasedOn" defaultValue={receipt.purchasedOn ?? ""} disabled={!editable} /></label>
          {receipt.total !== null ? <div className="fs12 sec">סה״כ בקבלה: ₪{receipt.total}</div> : null}
          {editable ? <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>שמירה</button> : null}
        </div>
        {receipt.sourceUrl ? <div className="fs11 muted" dir="ltr" style={{ overflowWrap: "anywhere" }}>{receipt.sourceUrl}</div> : null}
      </form>

      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>פריטים מהקבלה ({items.length})</span><span className="fs12 muted">{includedFood} ייכנסו למלאי</span></div>
        {items.length === 0 ? <div className="fs12 muted">לא זוהו פריטים. הוסיפו אותם ידנית למטה.</div> : null}
        {items.map((item) => (
          <div key={item.id} className="list-row receipt-item" style={{ padding: "10px 11px", alignItems: "flex-start", opacity: item.included ? 1 : 0.55 }}>
            <input
              type="checkbox"
              checked={item.included}
              disabled={!editable || pending}
              aria-label={"להכליל את " + item.rawName}
              onChange={(e) => update(item.id, { included: e.target.checked ? "1" : "0" })}
              style={{ marginTop: 8 }}
            />
            <div className="col" style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
                <input
                  className="input"
                  defaultValue={item.rawName}
                  disabled={!editable}
                  aria-label="שם הפריט בקבלה"
                  style={{ flex: "1 1 160px", minWidth: 0 }}
                  onBlur={(e) => e.target.value.trim() !== item.rawName && update(item.id, { rawName: e.target.value })}
                />
                <div className="row-center" style={{ gap: 6, flexWrap: "nowrap", flex: "1 1 250px" }}>
                <input
                  className="input"
                  type="number"
                  step="any"
                  min="0"
                  key={item.quantity}
                  defaultValue={item.quantity}
                  disabled={!editable}
                  aria-label={"כמות של " + item.rawName}
                  style={{ flex: "1 1 0", minWidth: 0, width: 76 }}
                  onBlur={(e) => Number(e.target.value) !== item.quantity && update(item.id, { quantity: e.target.value })}
                />
                <select
                  className="input"
                  value={item.unitId ?? ""}
                  disabled={!editable}
                  aria-label={"יחידת כמות של " + item.rawName}
                  style={{ flex: "1.3 1 0", minWidth: 0, width: 92 }}
                  onChange={(e) => {
                    const next = e.target.value;
                    const prevUnit = units.find((u) => u.id === item.unitId);
                    const nextUnit = units.find((u) => u.id === next);
                    const data: Record<string, string> = { unitId: next };
                    // Switching from weight (e.g. 0.97 ק״ג) to a counted unit: start from 1, still editable.
                    if (prevUnit?.measured && nextUnit && !nextUnit.measured) data.quantity = "1";
                    update(item.id, data);
                  }}
                >
                  <option value="">ללא יחידה</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                <input
                  className="input"
                  type="number"
                  step="any"
                  defaultValue={item.price ?? ""}
                  placeholder="₪"
                  disabled={!editable}
                  aria-label={"מחיר של " + item.rawName}
                  style={{ flex: "1 1 0", minWidth: 0, width: 80 }}
                  onBlur={(e) => (e.target.value === "" ? null : Number(e.target.value)) !== item.price && update(item.id, { price: e.target.value })}
                />
                </div>
              </div>
              <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
                <select
                  className="input"
                  value={item.productId ?? ""}
                  disabled={!editable}
                  aria-label="התאמה למוצר"
                  style={{ flex: "1 1 150px", minWidth: 0 }}
                  onChange={(e) => {
                    const productId = e.target.value;
                    const data: Record<string, string> = { productId };
                    // A matched product with its own unit sets the line's unit (same default as when the receipt is read).
                    const productUnit = products.find((p) => p.id === productId)?.unitId;
                    if (productUnit && productUnit !== item.unitId && units.some((u) => u.id === productUnit)) {
                      data.unitId = productUnit;
                      const prevUnit = units.find((u) => u.id === item.unitId);
                      const nextUnit = units.find((u) => u.id === productUnit);
                      if (prevUnit?.measured && nextUnit && !nextUnit.measured) data.quantity = "1";
                    }
                    update(item.id, data);
                  }}
                >
                  <option value="">➕ מוצר חדש: {item.rawName}</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select
                  className="input"
                  value={item.kind}
                  disabled={!editable}
                  aria-label="סוג פריט"
                  style={{ flex: "0 1 130px" }}
                  onChange={(e) => update(item.id, { kind: e.target.value })}
                >
                  <option value="food">מזון / מלאי</option>
                  <option value="household">ציוד ומוצרי בית</option>
                </select>
                <select
                  className="input"
                  value={item.locationId ?? ""}
                  disabled={!editable}
                  aria-label="מיקום"
                  style={{ flex: "0 1 120px" }}
                  onChange={(e) => update(item.id, { locationId: e.target.value })}
                >
                  <option value="">מיקום ברירת מחדל</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <DateField
                  defaultValue={item.bestBefore ?? ""}
                  disabled={!editable}
                  aria-label="תוקף"
                  style={{ flex: "0 1 160px" }}
                  onCommit={(v) => (v || null) !== item.bestBefore && update(item.id, { bestBefore: v })}
                />
                {item.barcode ? <span className="fs11 muted" dir="ltr">{item.barcode}</span> : null}
                {item.productId ? <span className="chip ok">הותאם למוצר קיים</span> : <span className="chip info">ייווצר מוצר חדש</span>}
              </div>
            </div>
            {editable ? (
              <button type="button" className="icon-btn" aria-label={"הסרת " + item.rawName} disabled={pending} onClick={() => call(deleteReceiptItemAction, { itemId: item.id })}>
                <Trash2 size={15} strokeWidth={1.85} aria-hidden />
              </button>
            ) : null}
          </div>
        ))}
      </div>

      {editable ? (
        <div className="card col" style={{ gap: 10 }}>
          <form
            className="row-center"
            style={{ gap: 6, flexWrap: "wrap" }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fd = new FormData(form);
              start(async () => {
                showToast((await addReceiptItemAction(fd)).message);
                form.reset();
              });
            }}
          >
            <input type="hidden" name="receiptId" value={receipt.id} />
            <input className="input" name="name" placeholder="הוספת פריט ידנית" aria-label="הוספת פריט ידנית" style={{ flex: "1 1 160px" }} />
            <input className="input" name="quantity" type="number" step="any" min="0" placeholder="כמות" aria-label="כמות" style={{ width: 80 }} />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
          </form>
          <form
            className="col"
            style={{ gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fd = new FormData(form);
              start(async () => {
                showToast((await appendReceiptTextAction(fd)).message);
                form.reset();
              });
            }}
          >
            <input type="hidden" name="receiptId" value={receipt.id} />
            <textarea className="input" name="text" rows={3} placeholder="או הדביקו כאן את טקסט הקבלה כדי להוסיף את הפריטים" aria-label="טקסט קבלה" />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>הוספה מהטקסט</button>
          </form>
        </div>
      ) : null}

      {confirmState ? (
        <div className="alert-banner" role="status"><div className="fs12" style={{ color: confirmState.ok ? "var(--primary-ink)" : "var(--danger)" }}>{confirmState.message}</div></div>
      ) : null}

      {editable ? (
        <form action={confirmAction} className="card col" style={{ gap: 8 }}>
          <input type="hidden" name="receiptId" value={receipt.id} />
          <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="createMissing" value="1" defaultChecked /> יצירת מוצרים חדשים לפריטים שלא הותאמו</label>
          <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="removeFromShopping" value="1" defaultChecked /> הסרת המוצרים שנקנו מרשימת הקניות</label>
          <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary" disabled={confirming || includedFood === 0}>
              <Check size={15} strokeWidth={2} aria-hidden /> {confirming ? "מוסיפים..." : "אישור והוספה למלאי (" + includedFood + ")"}
            </button>
            <button type="submit" formAction={discardReceiptAction} className="btn btn-danger-soft">ביטול הקבלה</button>
          </div>
          <div className="fs11 muted">פריטי ציוד ומוצרי בית נשמרים בקבלה אבל לא נכנסים למלאי המזון.</div>
        </form>
      ) : (
        <Link href="/inventory" className="btn btn-primary" style={{ alignSelf: "flex-start" }}>למלאי</Link>
      )}
    </div>
  );
}
