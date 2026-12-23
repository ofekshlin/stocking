"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Mic, Plus, ShoppingCart, Sparkles, Trash2 } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";
import {
  addShoppingItemAction,
  autoFillAction,
  clearCheckedAction,
  createListAction,
  deleteListAction,
  deleteShoppingItemAction,
  finishShoppingAction,
  pickShoppingItemAction,
  toggleShoppingItemAction,
  updateShoppingItemAction,
  type ShoppingActionResult,
} from "@/app/shopping-actions";
import { formatPrice, formatQty } from "@/lib/format";
import { Sheet } from "@/components/stock/sheet";

export interface LiveList {
  id: string;
  name: string;
  openCount: number;
  isDefault: boolean;
}

export interface LiveShoppingItem {
  id: string;
  productId: string | null;
  name: string;
  quantity: number | null;
  unitName: string | null;
  unitPlural: string | null;
  note: string | null;
  source: "manual" | "low_stock" | "expiring" | "recipe";
  checked: boolean;
  checkedByName: string | null;
  pickedQuantity: number;
  department: string;
  emoji: string | null;
}

const SOURCE_CHIP: Record<LiveShoppingItem["source"], { text: string; tone: string }> = {
  manual: { text: "ידני", tone: "neutral" },
  low_stock: { text: "מלאי נמוך", tone: "warn" },
  expiring: { text: "תפוגה", tone: "danger" },
  recipe: { text: "מתכון", tone: "accent" },
};

const DEPT_EMOJI: Record<string, string> = {
  "ירקות ופירות": "🥬",
  "מוצרי חלב וביצים": "🥛",
  "לחם ומאפים": "🍞",
  "בשר ודגים": "🍗",
  "קפואים": "🧊",
  "ניקיון": "🧽",
  "משקאות": "🥤",
  "חטיפים": "🍫",
};

export function LiveShoppingScreen({
  lists,
  activeListId,
  items,
  estimate,
}: {
  lists: LiveList[];
  activeListId: string;
  items: LiveShoppingItem[];
  estimate: { total: number; storeName: string | null };
}) {
  const router = useRouter();
  const { showToast } = useDemoStore();
  const { query } = useSearch();
  const [pending, start] = useTransition();
  const [shoppingMode, setShoppingMode] = useState(false);
  const [editing, setEditing] = useState<LiveShoppingItem | null>(null);
  const [newList, setNewList] = useState(false);
  const [listening, setListening] = useState(false);
  const [draft, setDraft] = useState("");

  const act = (action: (fd: FormData) => Promise<ShoppingActionResult>, data: Record<string, string | number | null | undefined>, after?: () => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) fd.set(k, String(v));
    start(async () => {
      const r = await action(fd);
      showToast(r.message);
      if (r.ok) after?.();
      router.refresh();
    });
  };

  const visible = useMemo(() => {
    const q = query.trim();
    return q ? items.filter((i) => i.name.includes(q) || (i.note ?? "").includes(q)) : items;
  }, [items, query]);

  const groups = useMemo(() => {
    const order = ["ירקות ופירות", "לחם ומאפים", "מוצרי חלב וביצים", "בשר ודגים", "קפואים", "יבשים", "שימורים", "תבלינים", "חטיפים", "משקאות", "ניקיון", "כללי"];
    const map = new Map<string, LiveShoppingItem[]>();
    for (const i of visible) map.set(i.department, [...(map.get(i.department) ?? []), i]);
    const rank = (d: string) => (order.includes(d) ? order.indexOf(d) : order.length);
    return [...map.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "he"))
      .map(([department, list]) => ({
        department,
        items: shoppingMode ? [...list].sort((a, b) => Number(a.checked) - Number(b.checked)) : list,
      }));
  }, [visible, shoppingMode]);

  const total = items.length;
  const collected = items.filter((i) => i.checked).length;
  const autoCount = items.filter((i) => i.source !== "manual").length;
  const lowCount = items.filter((i) => i.source === "low_stock").length;
  const activeList = lists.find((l) => l.id === activeListId);

  const dictate = () => {
    const w = window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void } ; webkitSpeechRecognition?: new () => { lang: string; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void } };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      showToast("הכתבה קולית לא נתמכת בדפדפן הזה");
      return;
    }
    const rec = new Ctor();
    rec.lang = "he-IL";
    rec.onresult = (e) => setDraft((d) => (d ? d + ", " : "") + (e.results[0]?.[0]?.transcript ?? ""));
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <div className="pills-row">
          {lists.map((l) => (
            <button key={l.id} type="button" className={"pill" + (l.id === activeListId ? " active" : "")} onClick={() => router.push("/shopping?list=" + l.id)}>
              {l.name} ({l.openCount})
            </button>
          ))}
          <button type="button" className="pill" onClick={() => setNewList(true)}>+ רשימה חדשה</button>
        </div>
        <div className="row-center" style={{ gap: 7 }}>
          <button type="button" className={"btn btn-sm " + (shoppingMode ? "btn-accent" : "btn-primary")} aria-pressed={shoppingMode} onClick={() => setShoppingMode((v) => !v)}>
            <ShoppingCart size={14} strokeWidth={1.85} aria-hidden /> {shoppingMode ? "יציאה ממצב קניות" : "מצב קניות בסופר"}
          </button>
          <button type="button" className="btn btn-soft btn-sm" disabled={pending} onClick={() => act(autoFillAction, { listId: activeListId })}>
            <Sparkles size={14} strokeWidth={1.85} aria-hidden /> מילוי אוטומטי
          </button>
        </div>
      </div>

      <form
        className="card row-center"
        style={{ gap: 6, flexWrap: "wrap" }}
        action={(fd) => act(addShoppingItemAction, { listId: activeListId, text: String(fd.get("text") ?? "") }, () => setDraft(""))}
      >
        <input
          className="input"
          name="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="הוסיפו פריט, או הדביקו רשימה: 2 חלב, לחם, ביצים"
          aria-label="פריט להוספה"
          style={{ flex: 1, minWidth: 180 }}
        />
        <button type="button" className={"mic-pill" + (listening ? " listening" : "")} onClick={dictate} aria-label="הכתבה קולית">
          <Mic size={13} strokeWidth={1.85} aria-hidden /> <span>{listening ? "מקשיב" : "הכתבה"}</span>
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !draft.trim()}><Plus size={14} strokeWidth={1.85} aria-hidden /> הוספה</button>
      </form>

      {autoCount ? (
        <div className="alert-banner primary not-phone">
          <div className="row-center">
            <span style={{ color: "var(--primary-ink)" }}><Sparkles size={17} strokeWidth={1.85} aria-hidden /></span>
            <div style={{ fontSize: 12.5 }}><strong style={{ color: "var(--primary-ink)" }}>מילוי חכם:</strong> {autoCount} פריטים נוספו אוטומטית ({lowCount} ממלאי נמוך · {autoCount - lowCount} ממתכונים ותפוגה קרובה)</div>
          </div>
          <span className="chip primary">משותף לבני הבית</span>
        </div>
      ) : null}

      <div className="wide-split main">
        <div className="col" style={{ gap: 12 }}>
          {groups.length ? groups.map((g) => (
            <div className="card col" style={{ gap: 8 }} key={g.department}>
              <div className="card-title"><span>{DEPT_EMOJI[g.department] ?? "🛒"} {g.department}</span><span className="fs12 muted">{g.items.length} פריטים</span></div>
              {g.items.map((i) => {
                const partial = !i.checked && i.pickedQuantity > 0;
                return (
                  <div className={"list-row" + (i.checked ? " row-done" : "")} key={i.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={i.checked}
                      aria-label={i.name}
                      className={"checkbox" + (i.checked ? " checked" : "")}
                      disabled={pending}
                      onClick={() => act(toggleShoppingItemAction, { itemId: i.id, checked: i.checked ? "0" : "1" })}
                    >
                      {i.checked ? <Check size={13} strokeWidth={2.2} aria-hidden /> : null}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="fs13 fw6">{i.emoji ? i.emoji + " " : ""}{i.name}</div>
                      <div className="fs11 muted">
                        {[
                          i.quantity ? formatQty(i.quantity, i.unitName, i.unitPlural) : null,
                          i.note,
                          i.checked && i.checkedByName ? "נאסף ע״י " + i.checkedByName : null,
                          partial ? "נאסף חלקית: " + i.pickedQuantity + "/" + (i.quantity ?? 1) : null,
                        ].filter(Boolean).join(" · ") || "הוספה ידנית"}
                      </div>
                    </div>
                    {shoppingMode && (i.quantity ?? 1) > 1 ? (
                      <span className="qty-stepper">
                        <button type="button" className="qty-btn" aria-label="פחות נאסף" disabled={pending || i.pickedQuantity <= 0} onClick={() => act(pickShoppingItemAction, { itemId: i.id, picked: i.pickedQuantity - 1 })}>−</button>
                        <span className="fs12">{i.checked ? i.quantity ?? 1 : i.pickedQuantity}</span>
                        <button type="button" className="qty-btn" aria-label="עוד נאסף" disabled={pending || i.checked} onClick={() => act(pickShoppingItemAction, { itemId: i.id, picked: (i.checked ? i.quantity ?? 1 : i.pickedQuantity) + 1 })}>+</button>
                      </span>
                    ) : null}
                    <span className={"chip " + (i.checked ? "ok" : partial ? "warn" : SOURCE_CHIP[i.source].tone)}>{i.checked ? "נאסף" : partial ? "חלקי" : SOURCE_CHIP[i.source].text}</span>
                    {!shoppingMode ? <button type="button" className="chip neutral" onClick={() => setEditing(i)} aria-label={"עריכת " + i.name}>עריכה</button> : null}
                  </div>
                );
              })}
            </div>
          )) : (
            <div className="card col" style={{ gap: 8, alignItems: "center", textAlign: "center", padding: 22 }}>
              <div style={{ fontSize: 34 }} aria-hidden>🛒</div>
              <div className="fw7">הרשימה ״{activeList?.name}״ ריקה</div>
              <div className="fs12 sec">הוסיפו פריטים למעלה, או לחצו ״מילוי אוטומטי״ כדי להוסיף מוצרים במלאי נמוך או שעומדים לפוג.</div>
            </div>
          )}
        </div>

        <div className="card col not-phone-flex" style={{ gap: 10 }}>
          <div className="card-title"><span>סיכום קנייה</span><span className="chip ok">{collected} / {total} נאספו</span></div>
          <div className="prog-track"><div className="prog-fill" style={{ width: (total ? Math.round((collected / total) * 100) : 0) + "%" }} /></div>
          <div className="row-between fs13"><span className="sec">הערכת עלות (לפי היסטוריה)</span><span className="fw7">{estimate.total ? "~" + formatPrice(estimate.total) : "—"}</span></div>
          <div className="row-between fs13"><span className="sec">סופר מועדף</span><span className="fw6">{estimate.storeName ?? "—"}</span></div>
          <div className="divider" />
          <div className="fs12 sec">בסיום הקנייה כל הפריטים שסומנו יעברו אוטומטית למלאי לפי מיקום ברירת מחדל ותוקף קטגוריה.</div>
          <button type="button" className="btn btn-primary" style={{ width: "100%" }} disabled={pending} onClick={() => act(finishShoppingAction, { listId: activeListId })}>
            <Check size={16} strokeWidth={1.85} aria-hidden /> סיים קנייה והעבר למלאי
          </button>
          {collected ? <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => act(clearCheckedAction, { listId: activeListId })}>ניקוי פריטים שנאספו</button> : null}
          {activeList && lists.length > 1 ? (
            <button type="button" className="btn btn-danger-soft btn-sm" disabled={pending} onClick={() => { if (window.confirm("למחוק את הרשימה " + activeList.name + "?")) { act(deleteListAction, { listId: activeListId }); router.push("/shopping"); } }}>
              <Trash2 size={13} strokeWidth={1.85} aria-hidden /> מחיקת הרשימה
            </button>
          ) : null}
        </div>
      </div>

      {total ? (
        <button type="button" className="btn btn-primary only-phone" style={{ width: "100%" }} disabled={pending} onClick={() => act(finishShoppingAction, { listId: activeListId })}>
          <Check size={16} strokeWidth={1.85} aria-hidden /> סיים קנייה והעבר למלאי ({collected}/{total})
        </button>
      ) : null}

      {editing ? (
        <Sheet title={"עריכה: " + editing.name} onClose={() => setEditing(null)}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => act(updateShoppingItemAction, { itemId: editing.id, quantity: String(fd.get("quantity") ?? ""), note: String(fd.get("note") ?? "") }, () => setEditing(null))}
          >
            <label className="field">כמות<input name="quantity" type="number" step="any" min="0" defaultValue={editing.quantity ?? ""} /></label>
            <label className="field">הערה<input name="note" defaultValue={editing.note ?? ""} placeholder="למשל: רק מהמותג הזה" /></label>
            <div className="row-center" style={{ gap: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={pending}>שמירה</button>
              <button type="button" className="btn btn-danger-soft" disabled={pending} onClick={() => act(deleteShoppingItemAction, { itemId: editing.id }, () => setEditing(null))}>הסרה מהרשימה</button>
            </div>
          </form>
        </Sheet>
      ) : null}

      {newList ? (
        <Sheet title="רשימת קניות חדשה" onClose={() => setNewList(false)}>
          <form className="col" style={{ gap: 10 }} action={(fd) => act(createListAction, { name: String(fd.get("name") ?? "") }, () => setNewList(false))}>
            <label className="field">שם הרשימה<input name="name" required maxLength={40} placeholder="למשל: פארם ומחסן" /></label>
            <button type="submit" className="btn btn-primary" disabled={pending}>יצירה</button>
          </form>
        </Sheet>
      ) : null}
    </>
  );
}
