"use client";

import { useState, useTransition } from "react";
import { Battery, Plus, Trash2, Wrench } from "lucide-react";
import { useSearch } from "@/components/app-shell";
import { useDemoStore } from "@/components/demo-store";
import * as A from "@/app/home-actions";
import { CustomFieldsEditor } from "@/components/custom-fields-editor";
import { DateField } from "@/components/ui/date-field";

type Result = Promise<A.HomeActionResult>;
export interface Equip { id: string; name: string; locationId: string | null; locationName: string | null; manualUrl: string | null; warrantyUntil: string | null; notes: string | null; instructions: string | null; emoji: string | null }
export interface Batt { id: string; deviceName: string; batteryType: string | null; quantity: number; lastCharged: string | null; expectedLifeDays: number | null; nextCharge: string | null; due: boolean }
export interface CustomList { id: string; name: string; description: string | null; items: { id: string; text: string; done: boolean }[] }
export interface CustomField { id: string; entity: string; name: string; fieldType: string }

const ENTITY_LABELS: Record<string, string> = { product: "מוצרים", equipment: "ציוד" };
const FIELD_TYPES: Record<string, string> = { text: "טקסט", number: "מספר", date: "תאריך", checkbox: "כן/לא" };

function fmt(day: string | null) {
  return day ? day.slice(8, 10) + "/" + day.slice(5, 7) + "/" + day.slice(0, 4) : "";
}

export function LiveHouseholdScreen(props: {
  locations: { id: string; name: string }[];
  equipment: Equip[];
  batteries: Batt[];
  lists: CustomList[];
  fields: CustomField[];
  customValues?: { equipment: Record<string, Record<string, string>> };
}) {
  const fieldsOf = (entity: string, id: string) =>
    props.fields.filter((f) => f.entity === entity).map((f) => ({ id: f.id, name: f.name, fieldType: f.fieldType, value: props.customValues?.equipment?.[id]?.[f.id] ?? "" }));
  const [tab, setTab] = useState(0);
  const { query } = useSearch();
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const q = query.trim();
  const m = (text: string | null | undefined) => !q || (text ?? "").includes(q);

  const act = (action: (fd: FormData) => Result, data: Record<string, string>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) fd.set(k, v);
    start(async () => showToast((await action(fd)).message));
  };
  const submit = (action: (fd: FormData) => Result) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await action(fd);
      showToast(r.message);
      if (r.ok) form.reset();
    });
  };

  // Tabs: 0 = all, 1 = equipment, 2 = batteries, 3 = custom lists and fields.
  const tabs = [
    { label: "הכל", Icon: null as typeof Wrench | null },
    { label: "ציוד ומכשירים (" + props.equipment.length + ")", Icon: Wrench },
    { label: "סוללות (" + props.batteries.length + ")", Icon: Battery },
    { label: "רשימות ושדות", Icon: null },
  ];

  const equipCard = (
    <div className="card col" style={{ gap: 8 }}>
      <div className="card-title"><span>ציוד ומכשירי בית</span></div>
      {props.equipment.filter((e) => m(e.name) || m(e.notes)).map((e) => (
        <details key={e.id} className="manage-item list-row" style={{ padding: "9px 11px", display: "block" }}>
          <summary className="row-center" style={{ gap: 8 }}>
            <span style={{ fontSize: 19 }} aria-hidden>{e.emoji || "🔌"}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="fs13 fw6">{e.name}</div>
              <div className="fs11 muted">{[e.locationName, e.warrantyUntil ? "אחריות עד " + fmt(e.warrantyUntil) : null].filter(Boolean).join(" · ") || "ללא פרטים"}</div>
            </div>
          </summary>
          <div className="col fs12" style={{ gap: 4, marginTop: 6 }}>
            {e.instructions ? <div><strong>הוראות שימוש:</strong> {e.instructions}</div> : null}
            {e.manualUrl ? <a href={e.manualUrl} target="_blank" rel="noreferrer" dir="ltr">{e.manualUrl}</a> : null}
            {e.notes ? <div><strong>הערות:</strong> {e.notes}</div> : null}
            {fieldsOf("equipment", e.id).length ? <CustomFieldsEditor entityId={e.id} fields={fieldsOf("equipment", e.id)} compact title="שדות מותאמים של הציוד" /> : null}
            <button type="button" className="btn btn-danger-soft btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => act(A.deleteEquipmentAction, { id: e.id }, "למחוק את הפריט?")}>מחיקה</button>
          </div>
        </details>
      ))}
      {!props.equipment.length ? <div className="fs12 muted">אין עדיין ציוד רשום.</div> : null}
      <form className="col" style={{ gap: 6 }} onSubmit={submit(A.saveEquipmentAction)}>
        <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
          <input className="input" name="name" placeholder="שם המכשיר / הציוד" aria-label="שם הציוד" style={{ flex: "2 1 150px", minWidth: 0 }} required />
          <input className="input" name="emoji" placeholder="אימוג׳י" aria-label="אימוג׳י" style={{ width: 70 }} maxLength={4} />
          <select className="input" name="locationId" aria-label="מיקום" defaultValue="">
            <option value="">מיקום</option>
            {props.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <DateField name="warrantyUntil" aria-label="אחריות עד" style={{ width: 160 }} />
        </div>
        <input className="input" name="instructions" placeholder="הוראות שימוש" aria-label="הוראות שימוש" />
        <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
          <input className="input" name="manualUrl" dir="ltr" placeholder="https:// manual link" aria-label="קישור להוראות" style={{ flex: "1 1 150px", minWidth: 0 }} />
          <input className="input" name="notes" placeholder="הערות" aria-label="הערות" style={{ flex: "1 1 150px", minWidth: 0 }} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
        </div>
      </form>

      <div className="card-title" style={{ marginTop: 8 }}><span>מעקב סוללות</span></div>
      {props.batteries.filter((b) => m(b.deviceName)).map((b) => (
        <div key={b.id} className="list-row" style={{ padding: "9px 11px" }}>
          <span style={{ fontSize: 19 }} aria-hidden>🔋</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="fs13 fw6">{b.deviceName}</div>
            <div className="fs11 muted">{[b.batteryType, b.quantity > 1 ? b.quantity + " סוללות" : null, b.lastCharged ? "נטענה / הוחלפה " + fmt(b.lastCharged) : null].filter(Boolean).join(" · ")}</div>
          </div>
          {b.nextCharge ? <span className={"chip " + (b.due ? "warn" : "neutral")}>הבאה: {fmt(b.nextCharge)}</span> : null}
          <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(A.chargeBatteryAction, { id: b.id })}>נטענה</button>
          <button type="button" className="icon-btn" aria-label={"מחיקת " + b.deviceName} onClick={() => act(A.deleteBatteryAction, { id: b.id })}><Trash2 size={14} strokeWidth={1.85} aria-hidden /></button>
        </div>
      ))}
      {!props.batteries.length ? <div className="fs12 muted">אין עדיין מעקב סוללות.</div> : null}
      <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.saveBatteryAction)}>
        <input className="input" name="deviceName" placeholder="מכשיר, למשל שלט מזגן" aria-label="שם המכשיר" style={{ flex: "2 1 150px", minWidth: 0 }} required />
        <input className="input" name="batteryType" placeholder="סוג, AA" aria-label="סוג סוללה" style={{ width: 90 }} />
        <input className="input" name="quantity" type="number" min="1" placeholder="כמות" aria-label="כמות" style={{ width: 76 }} />
        <DateField name="lastCharged" aria-label="נטענה לאחרונה" style={{ width: 160 }} />
        <input className="input" name="expectedLifeDays" type="number" min="1" placeholder="כל כמה ימים" aria-label="משך חיים בימים" style={{ width: 110 }} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
      </form>
    </div>
  );

  const customCard = (
    <div className="wide-split">
      <div className="card col" style={{ gap: 8 }}>
        <div className="card-title"><span>רשימות מותאמות</span></div>
        {props.lists.map((l) => (
          <div key={l.id} className="col" style={{ gap: 4, padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
            <div className="row-between"><span className="fs13 fw7">{l.name}</span><button type="button" className="icon-btn" aria-label={"מחיקת " + l.name} onClick={() => act(A.deleteCustomListAction, { id: l.id }, "למחוק את הרשימה?")}><Trash2 size={14} strokeWidth={1.85} aria-hidden /></button></div>
            {l.description ? <div className="fs11 muted">{l.description}</div> : null}
            {l.items.map((i) => (
              <div key={i.id} className="row-center fs12" style={{ gap: 6 }}>
                <input type="checkbox" checked={i.done} aria-label={i.text} onChange={(e) => act(A.toggleCustomListItemAction, { id: i.id, done: e.target.checked ? "1" : "0" })} />
                <span style={{ flex: 1, textDecoration: i.done ? "line-through" : undefined }}>{i.text}</span>
                <button type="button" className="icon-btn" aria-label={"הסרת " + i.text} onClick={() => act(A.deleteCustomListItemAction, { id: i.id })}><Trash2 size={13} strokeWidth={1.85} aria-hidden /></button>
              </div>
            ))}
            <form className="row-center" style={{ gap: 6 }} onSubmit={submit(A.addCustomListItemAction)}>
              <input type="hidden" name="listId" value={l.id} />
              <input className="input" name="text" placeholder="פריט חדש" aria-label="פריט חדש" style={{ flex: 1, minWidth: 0 }} required />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>הוספה</button>
            </form>
          </div>
        ))}
        <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.createCustomListAction)}>
          <input className="input" name="name" placeholder="רשימה חדשה, למשל Stayed at Home" aria-label="שם הרשימה" style={{ flex: "2 1 150px", minWidth: 0 }} required />
          <input className="input" name="description" placeholder="תיאור" aria-label="תיאור" style={{ flex: "1 1 120px", minWidth: 0 }} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> רשימה</button>
        </form>
      </div>
      <div className="card col" style={{ gap: 8 }}>
        <div className="card-title"><span>שדות מותאמים</span></div>
        {props.fields.filter((f) => f.entity in ENTITY_LABELS).map((f) => (
          <div key={f.id} className="row-between fs12">
            <span>{f.name} <span className="muted">· {ENTITY_LABELS[f.entity]} · {FIELD_TYPES[f.fieldType]}</span></span>
            <button type="button" className="icon-btn" aria-label={"מחיקת " + f.name} onClick={() => act(A.deleteCustomFieldAction, { id: f.id }, "למחוק את השדה?")}><Trash2 size={13} strokeWidth={1.85} aria-hidden /></button>
          </div>
        ))}
        {!props.fields.some((f) => f.entity in ENTITY_LABELS) ? <div className="fs12 muted">אין שדות מותאמים. שדות של ציוד נערכים ליד כל פריט בלשונית שלו; שדות של מוצרים נערכים בדף המוצר.</div> : null}
        <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.createCustomFieldAction)}>
          <input className="input" name="name" placeholder="שם השדה" aria-label="שם השדה" style={{ flex: "2 1 120px", minWidth: 0 }} required />
          <select className="input" name="entity" aria-label="סוג פריט" defaultValue="equipment">{Object.entries(ENTITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="input" name="fieldType" aria-label="סוג שדה" defaultValue="text">{Object.entries(FIELD_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> שדה</button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <div className="pills-row" role="tablist">
        {tabs.map((t, i) => (
          <button key={t.label} type="button" role="tab" aria-selected={tab === i} className={"pill" + (tab === i ? " active" : "")} onClick={() => setTab(i)}>
            {t.Icon ? <t.Icon size={13} strokeWidth={1.85} aria-hidden /> : null} {t.label}
          </button>
        ))}
      </div>
      {tab !== 3 ? equipCard : null}
      {tab === 3 ? customCard : null}
    </>
  );
}
