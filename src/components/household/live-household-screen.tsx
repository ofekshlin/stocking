"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Battery, Calendar, Check, Plus, RefreshCw, Trash2, Wrench } from "lucide-react";
import { useSearch } from "@/components/app-shell";
import { useDemoStore } from "@/components/demo-store";
import * as A from "@/app/home-actions";
import { CustomFieldsEditor } from "@/components/custom-fields-editor";
import { DateField } from "@/components/ui/date-field";

type Result = Promise<A.HomeActionResult>;
export interface Member { userId: string; name: string }
export interface Chore { id: string; title: string; intervalDays: number | null; assignedTo: string | null; lastDone: string | null; nextDue: string | null; overdue: boolean; dueToday: boolean }
export interface Task { id: string; title: string; category: string | null; due: string | null; assignedTo: string | null; done: boolean }
export interface Equip { id: string; name: string; locationId: string | null; locationName: string | null; manualUrl: string | null; warrantyUntil: string | null; notes: string | null; instructions: string | null; emoji: string | null }
export interface Batt { id: string; deviceName: string; batteryType: string | null; quantity: number; lastCharged: string | null; expectedLifeDays: number | null; nextCharge: string | null; due: boolean }
export interface CalItem { id: string; day: string; title: string; kind: "event" | "expiry" | "chore" | "task" | "battery"; href: string | null; hebrew: string }
export interface CustomList { id: string; name: string; description: string | null; items: { id: string; text: string; done: boolean }[] }
export interface CustomField { id: string; entity: string; name: string; fieldType: string }

const KIND_TONE: Record<CalItem["kind"], string> = { event: "primary", expiry: "danger", chore: "warn", task: "info", battery: "accent" };
const DAY_HEAD = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];
const ENTITY_LABELS: Record<string, string> = { product: "מוצרים", equipment: "ציוד", chore: "מטלות", task: "משימות" };
const FIELD_TYPES: Record<string, string> = { text: "טקסט", number: "מספר", date: "תאריך", checkbox: "כן/לא" };

function fmt(day: string | null) {
  return day ? day.slice(8, 10) + "/" + day.slice(5, 7) + "/" + day.slice(0, 4) : "";
}

function intervalLabel(days: number | null) {
  if (!days) return "חד פעמי";
  if (days === 1) return "כל יום";
  if (days === 7) return "כל שבוע";
  if (days === 14) return "כל שבועיים";
  if (days === 30 || days === 31) return "כל חודש";
  if (days === 365) return "כל שנה";
  return "כל " + days + " ימים";
}

export function LiveHouseholdScreen(props: {
  members: Member[];
  locations: { id: string; name: string }[];
  chores: Chore[];
  tasks: Task[];
  equipment: Equip[];
  batteries: Batt[];
  calendar: CalItem[];
  lists: CustomList[];
  fields: CustomField[];
  customValues?: { chores: Record<string, Record<string, string>>; equipment: Record<string, Record<string, string>>; tasks: Record<string, Record<string, string>> };
  month: string; // YYYY-MM
  today: string;
}) {
  const fieldsOf = (entity: string, id: string, group: "chores" | "equipment" | "tasks") =>
    props.fields.filter((f) => f.entity === entity).map((f) => ({ id: f.id, name: f.name, fieldType: f.fieldType, value: props.customValues?.[group]?.[id]?.[f.id] ?? "" }));
  const [tab, setTab] = useState(0);
  const { query } = useSearch();
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const q = query.trim();
  const m = (text: string | null | undefined) => !q || (text ?? "").includes(q);
  const memberName = (id: string | null) => props.members.find((x) => x.userId === id)?.name ?? null;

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

  const tabs = [
    { label: "הכל", Icon: null as typeof Check | null },
    { label: "מטלות חוזרות (" + props.chores.length + ")", Icon: RefreshCw },
    { label: "משימות (" + props.tasks.filter((t) => !t.done).length + ")", Icon: Check },
    { label: "ציוד ומכשירים (" + props.equipment.length + ")", Icon: Wrench },
    { label: "סוללות (" + props.batteries.length + ")", Icon: Battery },
    { label: "לוח שנה", Icon: Calendar, notPhone: false },
    { label: "רשימות ושדות", Icon: null },
  ];
  const show = (i: number) => tab === 0 || tab === i;

  const memberSelect = (name = "assignedTo", value?: string | null) => (
    <select className="input" name={name} defaultValue={value ?? ""} aria-label="שיוך לבן בית">
      <option value="">ללא שיוך</option>
      {props.members.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
    </select>
  );

  const choresCard = (
    <div className="card col" style={{ gap: 8 }}>
      <div className="card-title"><span>מטלות חוזרות</span><span className="chip warn">{props.chores.filter((c) => c.overdue || c.dueToday).length} להיום או באיחור</span></div>
      {props.chores.filter((c) => m(c.title)).map((c) => (
        <div key={c.id} className="col" style={{ gap: 4 }}>
        <div className="list-row" style={{ padding: "9px 11px" }}>
          <button type="button" className="icon-btn" aria-label={"סימון בוצע: " + c.title} disabled={pending} onClick={() => act(A.completeChoreAction, { id: c.id })}><Check size={15} strokeWidth={2} aria-hidden /></button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="fs13 fw6">{c.title}</div>
            <div className="fs11 muted">
              {intervalLabel(c.intervalDays)}{c.lastDone ? " · בוצע לאחרונה " + fmt(c.lastDone) : ""}{memberName(c.assignedTo) ? " · " + memberName(c.assignedTo) : ""}
            </div>
          </div>
          {c.nextDue ? <span className={"chip " + (c.overdue ? "danger" : c.dueToday ? "warn" : "neutral")}>{c.overdue ? "באיחור · " : c.dueToday ? "היום · " : "הבא: "}{fmt(c.nextDue)}</span> : null}
          <button type="button" className="icon-btn" aria-label={"מחיקת " + c.title} onClick={() => act(A.deleteChoreAction, { id: c.id }, "למחוק את המטלה?")}><Trash2 size={14} strokeWidth={1.85} aria-hidden /></button>
        </div>
        {fieldsOf("chore", c.id, "chores").length ? (
          <details className="custom-fields-details">
            <summary className="fs11">שדות מותאמים</summary>
            <CustomFieldsEditor entityId={c.id} fields={fieldsOf("chore", c.id, "chores")} compact title="שדות מותאמים של המטלה" />
          </details>
        ) : null}
        </div>
      ))}
      {!props.chores.length ? <div className="fs12 muted">אין עדיין מטלות חוזרות.</div> : null}
      <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.saveChoreAction)}>
        <input className="input" name="title" placeholder="מטלה חדשה, למשל החלפת פילטר מים" aria-label="שם המטלה" style={{ flex: "2 1 160px", minWidth: 0 }} required />
        <input className="input" name="intervalDays" type="number" min="1" placeholder="כל כמה ימים" aria-label="תדירות בימים" style={{ width: 110 }} />
        <DateField name="nextDue" aria-label="ביצוע הבא" style={{ width: 160 }} />
        {memberSelect()}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
      </form>

      <div className="card-title" style={{ marginTop: 8 }}><span>משימות</span></div>
      {props.tasks.filter((t) => m(t.title) || m(t.category)).map((t) => (
        <div key={t.id} className="col" style={{ gap: 4 }}>
        <div className="list-row" style={{ padding: "9px 11px", opacity: t.done ? 0.6 : 1 }}>
          <input type="checkbox" checked={t.done} aria-label={"סימון " + t.title} disabled={pending} onChange={(e) => act(A.toggleTaskAction, { id: t.id, done: e.target.checked ? "1" : "0" })} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="fs13 fw6" style={{ textDecoration: t.done ? "line-through" : undefined }}>{t.title}</div>
            <div className="fs11 muted">{[t.category, t.due ? "עד " + fmt(t.due) : null, memberName(t.assignedTo)].filter(Boolean).join(" · ")}</div>
          </div>
          <button type="button" className="icon-btn" aria-label={"מחיקת " + t.title} onClick={() => act(A.deleteTaskAction, { id: t.id })}><Trash2 size={14} strokeWidth={1.85} aria-hidden /></button>
        </div>
        {fieldsOf("task", t.id, "tasks").length ? (
          <details className="custom-fields-details">
            <summary className="fs11">שדות מותאמים</summary>
            <CustomFieldsEditor entityId={t.id} fields={fieldsOf("task", t.id, "tasks")} compact title="שדות מותאמים של המשימה" />
          </details>
        ) : null}
        </div>
      ))}
      {!props.tasks.length ? <div className="fs12 muted">אין משימות פתוחות.</div> : null}
      <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.saveTaskAction)}>
        <input className="input" name="title" placeholder="משימה חדשה" aria-label="שם המשימה" style={{ flex: "2 1 150px", minWidth: 0 }} required />
        <input className="input" name="category" placeholder="קטגוריה" aria-label="קטגוריה" style={{ width: 110 }} />
        <DateField name="due" aria-label="תאריך יעד" style={{ width: 160 }} />
        {memberSelect()}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
      </form>
    </div>
  );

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
            {fieldsOf("equipment", e.id, "equipment").length ? <CustomFieldsEditor entityId={e.id} fields={fieldsOf("equipment", e.id, "equipment")} compact title="שדות מותאמים של הציוד" /> : null}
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

  // Calendar grid
  const [y, mo] = props.month.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => props.month + "-" + String(i + 1).padStart(2, "0"))];
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, mo - 1 + n, 1));
    return "/household?month=" + d.toISOString().slice(0, 7);
  };
  const monthLabel = new Intl.DateTimeFormat("he-IL", { timeZone: "UTC", month: "long", year: "numeric" }).format(first);
  const monthItems = props.calendar.filter((c) => c.day.startsWith(props.month));

  const calendarCard = (
    <div className="card col" style={{ gap: 8, padding: "12px 15px" }}>
      <div className="card-title" style={{ flexWrap: "wrap", gap: 6 }}>
        <span className="row-center" style={{ gap: 6 }}>
          <Link href={shift(-1)} className="btn btn-secondary btn-sm" aria-label="חודש קודם">→</Link>
          <span>לוח שנה ביתי · {monthLabel}</span>
          <Link href={shift(1)} className="btn btn-secondary btn-sm" aria-label="חודש הבא">←</Link>
        </span>
        <span className="chip primary">{monthItems[0]?.hebrew ? "" : ""}{new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { timeZone: "UTC", month: "long" }).format(new Date(Date.UTC(y, mo - 1, 15)))}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4 }}>
        {DAY_HEAD.map((d) => <div key={d} className="fs11 muted" style={{ textAlign: "center" }}>{d}</div>)}
        {cells.map((day, i) => {
          const items = day ? props.calendar.filter((c) => c.day === day) : [];
          return (
            <div key={i} style={{ minHeight: 58, borderRadius: 9, padding: 4, background: day === props.today ? "var(--primary-soft)" : day ? "var(--surface-subtle)" : "transparent", border: day === props.today ? "1px solid var(--primary)" : "1px solid transparent" }}>
              {day ? <div className="fs11 fw6">{Number(day.slice(8, 10))}</div> : null}
              {items.slice(0, 3).map((c) => (
                <div key={c.id} className={"chip " + KIND_TONE[c.kind]} title={c.title} style={{ display: "block", fontSize: 10, padding: "1px 4px", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.href ? <Link href={c.href}>{c.title}</Link> : c.title}
                </div>
              ))}
              {items.length > 3 ? <div className="fs11 muted">+{items.length - 3}</div> : null}
            </div>
          );
        })}
      </div>
      <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
        <span className="chip danger">תוקף</span><span className="chip warn">מטלה</span><span className="chip info">משימה</span><span className="chip accent">סוללה</span><span className="chip primary">אירוע</span>
      </div>
      <form className="row-center" style={{ gap: 6, flexWrap: "wrap" }} onSubmit={submit(A.saveEventAction)}>
        <input className="input" name="title" placeholder="אירוע חדש" aria-label="כותרת האירוע" style={{ flex: "2 1 150px", minWidth: 0 }} required />
        <DateField name="date" aria-label="תאריך" style={{ width: 160 }} required />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
      </form>
      <div className="col" style={{ gap: 4 }}>
        {monthItems.map((c) => (
          <div key={c.id} className="row-between fs12">
            <span><span className={"chip " + KIND_TONE[c.kind]} style={{ marginInlineEnd: 6 }}>{fmt(c.day)}</span>{c.title} <span className="muted fs11">· {c.hebrew}</span></span>
            {c.kind === "event" ? <button type="button" className="icon-btn" aria-label={"מחיקת " + c.title} onClick={() => act(A.deleteEventAction, { id: c.id })}><Trash2 size={13} strokeWidth={1.85} aria-hidden /></button> : null}
          </div>
        ))}
      </div>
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
        {props.fields.map((f) => (
          <div key={f.id} className="row-between fs12">
            <span>{f.name} <span className="muted">· {ENTITY_LABELS[f.entity]} · {FIELD_TYPES[f.fieldType]}</span></span>
            <button type="button" className="icon-btn" aria-label={"מחיקת " + f.name} onClick={() => act(A.deleteCustomFieldAction, { id: f.id }, "למחוק את השדה?")}><Trash2 size={13} strokeWidth={1.85} aria-hidden /></button>
          </div>
        ))}
        {!props.fields.length ? <div className="fs12 muted">אין שדות מותאמים. שדות של ציוד, מטלות ומשימות נערכים ליד כל פריט בלשוניות שלו; שדות של מוצרים נערכים בדף המוצר.</div> : null}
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
      {tab !== 5 && tab !== 6 && (show(1) || show(2) || show(3) || show(4)) ? (
        <div className="wide-split">
          {show(1) || show(2) ? choresCard : null}
          {show(3) || show(4) ? equipCard : null}
        </div>
      ) : null}
      {tab === 0 || tab === 5 ? calendarCard : null}
      {tab === 6 ? customCard : null}
    </>
  );
}
