"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowLeftRight, Minus, PackageOpen, Pencil, Plus, ShoppingCart, Snowflake, Trash2, Undo2 } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import {
  addPriceAction,
  consumeAction,
  freezeAction,
  moveBatchAction,
  openBatchAction,
  purchaseAction,
  undoAction,
  updateBatchAction,
} from "@/app/stock-actions";
import { addProductToShoppingAction } from "@/app/shopping-actions";
import { expiryLabel, formatDateTime, formatShortDate, toDateInput } from "@/lib/dates";
import { formatPrice, formatQty } from "@/lib/format";
import type { LiveBatch, LiveItem, LiveMovement, LocationOption } from "@/lib/inventory-view";
import { useStockAction } from "./use-stock-action";
import { Sheet } from "./sheet";
import { ProductThumb, itemChips } from "./live-inventory-screen";
import { DateField } from "@/components/ui/date-field";

export interface ProductDetails {
  id: string;
  name: string;
  emoji: string | null;
  imageUrl: string | null;
  categoryName: string | null;
  locationName: string | null;
  parentId: string | null;
  parentName: string | null;
  unitId: string | null;
  unitName: string | null;
  unitPlural: string | null;
  minQuantity: number | null;
  daysAfterOpening: number | null;
  defaultShelfLifeDays: number | null;
  expiryKind: "best_before" | "expires";
  doNotFreeze: boolean;
  daysAfterFreezing: number | null;
  daysAfterThawing: number | null;
  defaultStoreName: string | null;
  notes: string | null;
  barcode: string | null;
}

export interface UnitOption {
  id: string;
  name: string;
}
export interface StoreOption {
  id: string;
  name: string;
}
export interface PriceRow {
  id: string;
  price: number;
  quantity: number;
  purchasedAt: string;
  storeName: string | null;
}
export interface SiblingVariant {
  id: string;
  name: string;
  quantity: number;
}

const MOVEMENT_LABELS: Record<string, string> = {
  purchase: "קנייה",
  consume: "צריכה",
  open: "פתיחה",
  move: "העברה",
  inventory: "עדכון מלאי",
  freeze: "הקפאה",
  unfreeze: "הפשרה",
  discard: "זריקה",
  undo: "ביטול פעולה",
};

export function movementTitle(m: LiveMovement): string {
  const qty = Math.abs(m.quantityDelta);
  const unit = m.unitPlural ?? m.unitName ?? "";
  switch (m.type) {
    case "purchase":
      return "קנייה +" + formatQty(qty, m.unitName, m.unitPlural) + (m.note ? " (" + m.note + ")" : "");
    case "consume":
      return "צריכה −" + formatQty(qty, m.unitName, m.unitPlural);
    case "discard":
      return "זריקה −" + formatQty(qty, m.unitName, m.unitPlural);
    case "move":
      return "העברה" + (m.fromLocation || m.toLocation ? " מ" + (m.fromLocation ?? "ללא מיקום") + " ל" + (m.toLocation ?? "ללא מיקום") : "") + (m.note ? " · " + m.note : "");
    case "open":
      return "פתיחת חבילה" + (m.toLocation && m.fromLocation !== m.toLocation ? " · הועבר ל" + m.toLocation : "");
    case "freeze":
      return "הקפאה" + (m.toLocation ? " · " + m.toLocation : "");
    case "unfreeze":
      return "הפשרה";
    case "inventory":
      return (m.note ?? "עדכון מלאי") + (m.quantityDelta ? " (" + (m.quantityDelta > 0 ? "+" : "") + m.quantityDelta + (unit ? " " + unit : "") + ")" : "");
    default:
      return MOVEMENT_LABELS[m.type] ?? m.type;
  }
}

export function MovementRow({ m, showProduct = false }: { m: LiveMovement; showProduct?: boolean }) {
  const { run, pending } = useStockAction();
  const delta = m.quantityDelta;
  return (
    <div className="list-row" style={{ padding: "8px 11px", opacity: m.undoneAt ? 0.55 : 1 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="fs13 fw6" style={{ textDecoration: m.undoneAt ? "line-through" : undefined }}>
          {showProduct ? <Link href={"/products/" + m.productId}>{m.productName}</Link> : null}
          {showProduct ? " · " : ""}
          {movementTitle(m)}
        </div>
        <div className="fs11 muted">{formatDateTime(new Date(m.createdAt))}{m.userName ? " · " + m.userName : ""}{m.undoneAt ? " · בוטל" : ""}</div>
      </div>
      {delta ? <span className={"chip " + (delta > 0 ? "ok" : "warn")}>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</span> : null}
      {m.canUndo ? (
        <button type="button" className="chip neutral" disabled={pending} onClick={() => run(undoAction, { movementId: m.id })}>
          <Undo2 size={12} strokeWidth={1.85} aria-hidden /> בטל
        </button>
      ) : null}
    </div>
  );
}

type Dialog =
  | { kind: "purchase" }
  | { kind: "consume" }
  | { kind: "move"; batch: LiveBatch }
  | { kind: "freeze"; batch: LiveBatch; frozen: boolean }
  | { kind: "edit"; batch: LiveBatch }
  | { kind: "price" }
  | null;

export function LiveProductScreen(props: {
  product: ProductDetails;
  item: LiveItem;
  batches: LiveBatch[];
  movements: LiveMovement[];
  locations: LocationOption[];
  units: UnitOption[];
  stores: StoreOption[];
  prices: PriceRow[];
  priceSummary: { lastPrice: number | null; lastStoreName: string | null; averagePrice: number | null };
  siblings: SiblingVariant[];
}) {
  const { product, item, batches, movements, locations, units, stores, prices, priceSummary, siblings } = props;
  const { run, pending } = useStockAction();
  const { showToast } = useDemoStore();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [shopPending, startShop] = useTransition();
  const close = () => setDialog(null);
  const unitLabel = product.unitPlural ?? product.unitName ?? "";

  const nextDays = item.daysLeft;
  const opened = batches.filter((b) => b.openedAt).length;

  const hero = (
    <div className="card col" style={{ gap: 12 }}>
      <div className="row-between" style={{ gap: 8 }}>
        <div className="row-center" style={{ gap: 12, minWidth: 0 }}>
          <ProductThumb emoji={product.emoji} imageUrl={product.imageUrl} size={54} />
          <div style={{ minWidth: 0 }}>
            <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700 }}>{product.name}</span>
              {opened ? <span className="chip info">{opened} פתוח</span> : null}
              {product.doNotFreeze ? <span className="chip neutral">לא להקפיא</span> : null}
            </div>
            <div className="fs12 sec" style={{ marginTop: 2 }}>
              {[
                product.parentName ? "מוצר אב: " + product.parentName : null,
                product.categoryName,
                product.locationName ? "מיקום: " + product.locationName : null,
              ].filter(Boolean).join(" · ") || "ללא פרטי קטלוג"}
            </div>
          </div>
        </div>
        <div className="row-center" style={{ gap: 6 }}>
          {product.minQuantity ? <span className="chip warn not-phone">מינ׳: {formatQty(product.minQuantity, product.unitName, product.unitPlural)}</span> : null}
          <Link href={"/products/" + product.id + "/edit"} className="icon-btn" aria-label="עריכת מוצר"><Pencil size={15} strokeWidth={1.85} aria-hidden /></Link>
        </div>
      </div>

      <div className="stats-grid">
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">במלאי כרגע</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>{formatQty(item.quantity, product.unitName, product.unitPlural)}</div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">תפוגה קרובה</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2, color: item.expiringSoon || item.expired ? "var(--danger)" : undefined }}>
            {nextDays !== null ? expiryLabel(nextDays, item.nextExpiryKind) : "—"}
          </div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">חנות ומחיר אחרון</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>
            {priceSummary.lastPrice !== null ? formatPrice(priceSummary.lastPrice) + (priceSummary.lastStoreName ? " · " + priceSummary.lastStoreName : "") : product.defaultStoreName ?? "—"}
          </div>
        </div>
        <div style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "9px 11px" }}>
          <div className="fs11 muted">תוקף אחרי פתיחה</div>
          <div className="fw7" style={{ fontSize: 16, marginTop: 2 }}>{product.daysAfterOpening ? product.daysAfterOpening + " ימים" : "—"}</div>
        </div>
      </div>

      <div className="prod-chips">
        {itemChips(item).map((c) => <span key={c.text} className={"chip " + c.tone}>{c.text}</span>)}
      </div>

      <div className="row-center" style={{ flexWrap: "wrap", gap: 7 }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || item.quantity <= 0} onClick={() => run(consumeAction, { productId: product.id, quantity: item.step })}><Minus size={14} strokeWidth={1.85} aria-hidden /> השתמשתי</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setDialog({ kind: "purchase" })}><Plus size={14} strokeWidth={1.85} aria-hidden /> קניתי</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={item.quantity <= 0} onClick={() => setDialog({ kind: "consume" })}>צריכה / נגמר</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={item.quantity <= 0 || !batches.length} onClick={() => setDialog({ kind: "move", batch: batches[0] })}><ArrowLeftRight size={14} strokeWidth={1.85} aria-hidden /> העבר מיקום</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={shopPending} onClick={() => startShop(async () => { const fd = new FormData(); fd.set("productId", product.id); const r = await addProductToShoppingAction(fd); showToast(r.message); })}><ShoppingCart size={14} strokeWidth={1.85} aria-hidden /> הוסף לקניות</button>
        <Link href={"/stock/count?product=" + product.id} className="btn btn-secondary btn-sm">ספירה</Link>
      </div>
      {product.notes ? <div className="fs12 sec">📝 {product.notes}</div> : null}
    </div>
  );

  const batchList = (
    <div className="card col" style={{ gap: 9 }}>
      <div className="card-title"><span>אצוות וחבילות ({batches.length})</span><span className="fs12 muted">לפי תפוגה קרובה</span></div>
      {batches.length ? batches.map((b, idx) => (
        <div className="list-row col" key={b.id} style={{ alignItems: "stretch", gap: 7 }}>
          <div className="row-between" style={{ gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
                <span className="fw6 fs13">חבילה #{batches.length - idx} · {formatQty(b.quantity, product.unitName, product.unitPlural)}</span>
                <span className={"chip " + (b.openedAt ? "info" : "neutral")}>{b.openedAt ? "פתוח" : "סגור"}</span>
                {b.frozen ? <span className="chip info">❄️ קפוא</span> : b.thawedAt ? <span className="chip neutral">הופשר</span> : null}
              </div>
              <div className="fs11 sec" style={{ marginTop: 2 }}>
                {[
                  b.locationName ? (b.locationEmoji ?? "") + " " + b.locationName : "ללא מיקום",
                  b.purchasedAt ? "נקנה ב־" + formatShortDate(new Date(b.purchasedAt)) + (b.storeName ? " (" + b.storeName + (b.price !== null ? " · " + formatPrice(b.price) : "") + ")" : "") : null,
                  b.openedAt ? "נפתח ב־" + formatShortDate(new Date(b.openedAt)) : null,
                  b.bestBefore ? (b.expiryKind === "expires" ? "פג תוקף ב־" : "עדיף לפני ") + formatShortDate(new Date(b.bestBefore)) : null,
                  b.effectiveReason === "opened" && b.effectiveDate ? "תוקף אחרי פתיחה עד " + formatShortDate(new Date(b.effectiveDate)) : null,
                  b.effectiveReason === "thawed" && b.effectiveDate ? "תוקף אחרי הפשרה עד " + formatShortDate(new Date(b.effectiveDate)) : null,
                ].filter(Boolean).join(" · ")}
              </div>
            </div>
            {b.daysLeft !== null ? (
              <span className={"chip " + (b.daysLeft < 0 ? "danger" : b.daysLeft <= 2 ? "danger" : b.daysLeft <= 7 ? "warn" : "ok")}>
                {b.daysLeft < 0 ? "פג" : b.daysLeft === 0 ? "היום" : b.daysLeft === 1 ? "מחר" : "בעוד " + b.daysLeft + " ימים"}
              </span>
            ) : null}
          </div>
          <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
            {!b.openedAt ? (
              <button type="button" className="chip neutral" disabled={pending} onClick={() => run(openBatchAction, { batchId: b.id })}><PackageOpen size={12} strokeWidth={1.85} aria-hidden /> פתיחה</button>
            ) : null}
            <button type="button" className="chip neutral" disabled={pending || b.quantity <= 0} onClick={() => run(consumeAction, { productId: product.id, batchId: b.id, quantity: Math.min(item.step, b.quantity) })}>השתמשתי</button>
            <button type="button" className="chip neutral" onClick={() => setDialog({ kind: "move", batch: b })}><ArrowLeftRight size={12} strokeWidth={1.85} aria-hidden /> העברה</button>
            {b.frozen ? (
              <button type="button" className="chip neutral" onClick={() => setDialog({ kind: "freeze", batch: b, frozen: false })}><Snowflake size={12} strokeWidth={1.85} aria-hidden /> הפשרה</button>
            ) : (
              <button type="button" className="chip neutral" onClick={() => (product.doNotFreeze ? showToast("המוצר מסומן כלא מתאים להקפאה") : setDialog({ kind: "freeze", batch: b, frozen: true }))}><Snowflake size={12} strokeWidth={1.85} aria-hidden /> הקפאה{product.doNotFreeze ? " (לא מומלץ)" : ""}</button>
            )}
            <button type="button" className="chip neutral" onClick={() => setDialog({ kind: "edit", batch: b })}><Pencil size={12} strokeWidth={1.85} aria-hidden /> תפוגה וכמות</button>
            <button type="button" className="chip neutral" disabled={pending} onClick={() => run(consumeAction, { productId: product.id, batchId: b.id, all: "1", discard: "1" })}><Trash2 size={12} strokeWidth={1.85} aria-hidden /> זריקה</button>
          </div>
        </div>
      )) : <div className="fs12 muted">אין חבילות במלאי. לחצו ״קניתי״ כדי להוסיף.</div>}
    </div>
  );

  const history = (
    <div className="col" style={{ gap: 12 }}>
      <div className="card col" style={{ gap: 9 }}>
        <div className="card-title">
          <span>יומן תנועות ומחירים</span>
          <span className="fs12" style={{ color: "var(--primary-ink)" }}>{priceSummary.averagePrice !== null ? "ממוצע " + formatPrice(priceSummary.averagePrice) : ""}</span>
        </div>
        {movements.length ? movements.slice(0, 8).map((m) => <MovementRow key={m.id} m={m} />) : <div className="fs12 muted">אין תנועות עדיין.</div>}
        {movements.length > 8 ? <Link href={"/stock/log?product=" + product.id} className="fs12" style={{ color: "var(--primary-ink)" }}>כל התנועות ←</Link> : null}
      </div>

      <div className="card col" style={{ gap: 9 }}>
        <div className="card-title">
          <span>מחירים לפי חנות</span>
          <button type="button" className="chip primary" onClick={() => setDialog({ kind: "price" })}>+ מחיר</button>
        </div>
        {prices.length ? prices.slice(0, 5).map((p) => (
          <div className="list-row" key={p.id} style={{ padding: "8px 11px" }}>
            <div style={{ flex: 1 }}><div className="fs13 fw6">{p.storeName ?? "ללא חנות"}</div><div className="fs11 muted">{formatShortDate(new Date(p.purchasedAt))}{p.quantity !== 1 ? " · " + p.quantity + " " + unitLabel : ""}</div></div>
            <span className="chip neutral">{formatPrice(p.price / (p.quantity || 1))} ליח׳</span>
          </div>
        )) : <div className="fs12 muted">עוד לא נרשמו מחירים.</div>}
      </div>

      {product.parentName ? (
        <div className="card col" style={{ gap: 9 }}>
          <div className="card-title"><span>מוצר אב: {product.parentName}</span></div>
          {siblings.map((s) => (
            <Link href={"/products/" + s.id} className="list-row" key={s.id} style={{ padding: "8px 11px" }}>
              <div style={{ flex: 1 }} className="fs13 fw6">{s.name}{s.id === product.id ? " (המוצר הזה)" : ""}</div>
              <span className="chip neutral">{formatQty(s.quantity, product.unitName, product.unitPlural)}</span>
            </Link>
          ))}
          <div className="fs12 sec">סה״כ תחת {product.parentName}: {formatQty(siblings.reduce((a, s) => a + s.quantity, 0), product.unitName, product.unitPlural)}</div>
        </div>
      ) : null}

      <div className="card col" style={{ gap: 6 }}>
        <div className="card-title"><span>פרטי קטלוג</span><Link href={"/products/" + product.id + "/edit"} className="fs12" style={{ color: "var(--primary-ink)" }}>עריכה</Link></div>
        <div className="fs12 sec">יחידת מלאי: {product.unitName ?? "—"} · ימי ברירת מחדל לתפוגה: {product.defaultShelfLifeDays ?? "לפי קטגוריה"} · סוג תפוגה: {product.expiryKind === "expires" ? "פג תוקף" : "עדיף לפני"}</div>
        <div className="fs12 sec">הקפאה: {product.doNotFreeze ? "לא מתאים להקפאה" : "מותר"}{product.daysAfterFreezing ? " · " + product.daysAfterFreezing + " ימים קפוא" : ""}{product.daysAfterThawing ? " · " + product.daysAfterThawing + " ימים אחרי הפשרה" : ""}</div>
        {product.barcode ? <div className="fs12 sec" dir="rtl">ברקוד: <span dir="ltr">{product.barcode}</span></div> : null}
      </div>
    </div>
  );

  return (
    <>
      {hero}
      <div className="wide-split">
        {batchList}
        {history}
      </div>

      {dialog?.kind === "purchase" ? (
        <Sheet title={"קניתי: " + product.name} onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => {
              fd.set("productId", product.id);
              run(purchaseAction, Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])), (r) => r.ok && close());
            }}
          >
            <div className="form-grid">
              <label className="field">כמות<input name="quantity" type="number" inputMode="decimal" step="any" min="0" defaultValue={1} required /></label>
              <label className="field">יחידה
                <select name="unitId" defaultValue={product.unitId ?? ""}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </label>
              <label className="field">מיקום
                <select name="locationId" defaultValue={item.defaultLocationId ?? ""}>
                  <option value="">ללא מיקום</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.emoji} {l.name}</option>)}
                </select>
              </label>
              <label className="field">{product.expiryKind === "expires" ? "תאריך תפוגה" : "עדיף לפני"}<DateField name="bestBefore" /></label>
              <label className="field">חנות
                <select name="storeId" defaultValue="">
                  <option value="">חנות ברירת המחדל</option>
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="field">מחיר ליחידה (₪)<input name="price" type="number" inputMode="decimal" step="0.01" min="0" /></label>
            </div>
            <div className="fs11 muted">אם לא מזינים תאריך, הוא מחושב מימי ברירת המחדל של המוצר או הקטגוריה. יחידה אחרת מומרת לפי טבלת ההמרות.</div>
            <button type="submit" className="btn btn-primary" disabled={pending}>הוספה למלאי</button>
          </form>
        </Sheet>
      ) : null}

      {dialog?.kind === "consume" ? (
        <Sheet title={"צריכה: " + product.name} onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => {
              const data = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
              run(consumeAction, { ...data, productId: product.id }, (r) => r.ok && close());
            }}
          >
            <div className="form-grid">
              <label className="field">כמות<input name="quantity" type="number" inputMode="decimal" step="any" min="0" defaultValue={item.step} /></label>
              <label className="field">יחידה
                <select name="unitId" defaultValue={product.unitId ?? ""}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </label>
            </div>
            <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary" disabled={pending}>רישום צריכה</button>
              <button type="submit" name="all" value="1" className="btn btn-secondary" disabled={pending}>נגמר</button>
              <button type="submit" name="discard" value="1" className="btn btn-danger-soft" disabled={pending}>נזרק</button>
            </div>
            <div className="fs11 muted">הצריכה יורדת קודם מחבילות פתוחות, ואחר כך מהחבילה עם התפוגה הקרובה.</div>
          </form>
        </Sheet>
      ) : null}

      {dialog?.kind === "move" ? (
        <Sheet title="העברה בין מיקומים" onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => run(moveBatchAction, Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])), (r) => r.ok && close())}
          >
            <label className="field">חבילה
              <select name="batchId" defaultValue={dialog.batch.id}>
                {batches.map((b, i) => <option key={b.id} value={b.id}>חבילה #{batches.length - i} · {formatQty(b.quantity, product.unitName, product.unitPlural)} · {b.locationName ?? "ללא מיקום"}</option>)}
              </select>
            </label>
            <label className="field">מיקום יעד
              <select name="toLocationId" required defaultValue="">
                <option value="" disabled>בחרו מיקום</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.emoji} {l.name}</option>)}
              </select>
            </label>
            <label className="field">כמות להעברה (ריק = כל החבילה)<input name="quantity" type="number" inputMode="decimal" step="any" min="0" /></label>
            <button type="submit" className="btn btn-primary" disabled={pending}>העברה</button>
          </form>
        </Sheet>
      ) : null}

      {dialog?.kind === "freeze" ? (
        <Sheet title={dialog.frozen ? "הקפאה" : "הפשרה"} onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => run(freezeAction, { batchId: dialog.batch.id, frozen: dialog.frozen ? "1" : "0", toLocationId: String(fd.get("toLocationId") ?? "") }, (r) => r.ok && close())}
          >
            <div className="fs13 sec">
              {dialog.frozen
                ? "החבילה תסומן כקפואה" + (product.daysAfterFreezing ? " ותקבל תוקף של " + product.daysAfterFreezing + " ימים מההקפאה" : "") + "."
                : "החבילה תסומן כמופשרת" + (product.daysAfterThawing ? " ותקבל תוקף של " + product.daysAfterThawing + " ימים מההפשרה" : "") + "."}
            </div>
            <label className="field">מיקום
              <select name="toLocationId" defaultValue={dialog.frozen ? locations.find((l) => l.isFreezer)?.id ?? "" : product.locationName ? locations.find((l) => l.name === product.locationName)?.id ?? "" : ""}>
                <option value="">אוטומטי</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.emoji} {l.name}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>{dialog.frozen ? "הקפאה" : "הפשרה"}</button>
          </form>
        </Sheet>
      ) : null}

      {dialog?.kind === "edit" ? (
        <Sheet title="תפוגה וכמות של החבילה" onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => run(updateBatchAction, { batchId: dialog.batch.id, bestBefore: String(fd.get("bestBefore") ?? ""), quantity: String(fd.get("quantity") ?? "") }, (r) => r.ok && close())}
          >
            <label className="field">{dialog.batch.expiryKind === "expires" ? "תאריך תפוגה" : "עדיף לפני"}
              <DateField name="bestBefore" defaultValue={toDateInput(dialog.batch.bestBefore ? new Date(dialog.batch.bestBefore) : null)} />
            </label>
            <label className="field">כמות<input name="quantity" type="number" inputMode="decimal" step="any" min="0" defaultValue={dialog.batch.quantity} /></label>
            <button type="submit" className="btn btn-primary" disabled={pending}>שמירה</button>
          </form>
        </Sheet>
      ) : null}

      {dialog?.kind === "price" ? (
        <Sheet title="רישום מחיר" onClose={close}>
          <form
            className="col"
            style={{ gap: 10 }}
            action={(fd) => run(addPriceAction, { productId: product.id, price: String(fd.get("price") ?? ""), storeId: String(fd.get("storeId") ?? ""), quantity: String(fd.get("quantity") ?? "1") }, (r) => r.ok && close())}
          >
            <div className="form-grid">
              <label className="field">מחיר (₪)<input name="price" type="number" step="0.01" min="0" required /></label>
              <label className="field">עבור כמות<input name="quantity" type="number" step="any" min="0" defaultValue={1} /></label>
            </div>
            <label className="field">חנות
              <select name="storeId" defaultValue="">
                <option value="">ללא חנות</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>שמירה</button>
          </form>
        </Sheet>
      ) : null}
    </>
  );
}
