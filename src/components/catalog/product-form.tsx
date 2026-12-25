"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ImagePlus, Search } from "lucide-react";
import { saveProductAction, type StockActionResult } from "@/app/stock-actions";
import { DateField } from "@/components/ui/date-field";

export interface Option {
  id: string;
  name: string;
  emoji?: string | null;
}

export interface ProductFormValues {
  id?: string;
  name: string;
  emoji: string;
  imageUrl: string;
  categoryId: string;
  defaultLocationId: string;
  unitId: string;
  parentProductId: string;
  minQuantity: string;
  defaultShelfLifeDays: string;
  daysAfterOpening: string;
  openLocationId: string;
  expiryKind: "best_before" | "expires";
  defaultStoreId: string;
  doNotFreeze: boolean;
  daysAfterFreezing: string;
  daysAfterThawing: string;
  notes: string;
  barcode: string;
}

const EMOJI_CHOICES = ["📦", "🥛", "🥚", "🧀", "🍞", "🥬", "🍅", "🍎", "🍌", "🥕", "🧅", "🥔", "🍗", "🐟", "🥩", "🍝", "🍚", "🥫", "🧂", "🫒", "☕", "🥤", "🍫", "🧊", "🧻", "🧽"];

/** Resizes an uploaded image to at most 320px and returns a compact JPEG data URL. */
async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function ProductForm({
  values,
  categories,
  locations,
  units,
  parents,
  stores,
}: {
  values: ProductFormValues;
  categories: Option[];
  locations: Option[];
  units: Option[];
  parents: Option[];
  stores: Option[];
}) {
  const [state, action, pending] = useActionState<StockActionResult | null, FormData>(saveProductAction, null);
  const [emoji, setEmoji] = useState(values.emoji);
  const [imageUrl, setImageUrl] = useState(values.imageUrl);
  const [imageError, setImageError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState(values.imageUrl.startsWith("http") ? values.imageUrl : "");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    try {
      setImageUrl(await fileToDataUrl(file));
    } catch {
      setImageError("לא הצלחנו לקרוא את התמונה");
    }
  };

  return (
    <form action={action} className="col" style={{ gap: 12 }}>
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <input type="hidden" name="emoji" value={emoji} />
      <input type="hidden" name="imageUrl" value={imageUrl} />

      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>פרטי המוצר</span></div>
        <div className="row-center" style={{ gap: 12, alignItems: "flex-start" }}>
          <div className="prod-thumb" style={{ width: 72, height: 72, fontSize: 36, borderRadius: 20, overflow: "hidden", flexShrink: 0 }} aria-hidden>
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              emoji || "📦"
            )}
          </div>
          <div className="col" style={{ gap: 8, flex: 1 }}>
            <label className="field">שם המוצר<input name="name" defaultValue={values.name} required maxLength={100} placeholder="למשל: חלב תנובה 3%" /></label>
            <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                <ImagePlus size={14} strokeWidth={1.85} aria-hidden /> העלאה או צילום
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                בחירה מהגלריה
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
              {imageUrl ? <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => setImageUrl("")}>הסרת תמונה</button> : null}
            </div>
          </div>
        </div>
        <div className="row-center" style={{ gap: 6 }}>
          <input className="input" dir="ltr" placeholder="או הדביקו כתובת תמונה מהרשת (https://...)" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} aria-label="כתובת תמונה" />
          <a
            className="btn btn-secondary btn-sm"
            href={"https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(values.name || "מוצר")}
            target="_blank"
            rel="noreferrer"
            title="חיפוש תמונה ברשת"
          >
            <Search size={14} strokeWidth={1.85} aria-hidden /> חיפוש ברשת
          </a>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => { if (/^https:\/\//i.test(urlInput.trim())) { setImageUrl(urlInput.trim()); setImageError(null); } else setImageError("הדביקו כתובת שמתחילה ב־https://"); }}>שימוש</button>
        </div>
        {imageError ? <div className="fs12" style={{ color: "var(--danger)" }}>{imageError}</div> : null}
        <div>
          <div className="fs12 sec" style={{ marginBottom: 6 }}>אייקון (כשאין תמונה)</div>
          <div className="row-center" style={{ gap: 4, flexWrap: "wrap" }}>
            {EMOJI_CHOICES.map((e) => (
              <button key={e} type="button" className={"emoji-choice" + (emoji === e ? " active" : "")} onClick={() => setEmoji(e)} aria-label={"אייקון " + e} aria-pressed={emoji === e}>{e}</button>
            ))}
          </div>
        </div>
        <div className="form-grid">
          <label className="field">קטגוריה
            <select name="categoryId" defaultValue={values.categoryId}>
              <option value="">ללא קטגוריה</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">מיקום ברירת מחדל
            <select name="defaultLocationId" defaultValue={values.defaultLocationId}>
              <option value="">ללא מיקום</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{(l.emoji ?? "") + " " + l.name}</option>)}
            </select>
          </label>
          <label className="field">יחידת מלאי
            <select name="unitId" defaultValue={values.unitId}>
              <option value="">ללא יחידה</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="field">מוצר אב
            <select name="parentProductId" defaultValue={values.parentProductId}>
              <option value="">ללא מוצר אב</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="field">ברקוד<input name="barcode" defaultValue={values.barcode} dir="ltr" inputMode="numeric" placeholder="7290..." /></label>
          <label className="field">חנות ברירת מחדל
            <select name="defaultStoreId" defaultValue={values.defaultStoreId}>
              <option value="">ללא חנות</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>מלאי ותפוגה</span></div>
        <div className="form-grid">
          <label className="field">כמות מינימום<input name="minQuantity" type="number" step="any" min="0" defaultValue={values.minQuantity} placeholder="למשל 2" /></label>
          <label className="field">ימי ברירת מחדל עד תפוגה<input name="defaultShelfLifeDays" type="number" min="0" defaultValue={values.defaultShelfLifeDays} placeholder="לפי הקטגוריה" /></label>
          <label className="field">סוג תאריך
            <select name="expiryKind" defaultValue={values.expiryKind}>
              <option value="best_before">עדיף לפני</option>
              <option value="expires">פג תוקף</option>
            </select>
          </label>
          <label className="field">ימים אחרי פתיחה<input name="daysAfterOpening" type="number" min="0" defaultValue={values.daysAfterOpening} placeholder="למשל 5" /></label>
          <label className="field">מיקום אחרי פתיחה
            <select name="openLocationId" defaultValue={values.openLocationId}>
              <option value="">להשאיר במיקום הנוכחי</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{(l.emoji ?? "") + " " + l.name}</option>)}
            </select>
          </label>
        </div>
        <label className="row-center fs13" style={{ gap: 8 }}>
          <input type="checkbox" name="doNotFreeze" defaultChecked={values.doNotFreeze} /> המוצר לא מתאים להקפאה
        </label>
        <div className="form-grid">
          <label className="field">ימים בהקפאה<input name="daysAfterFreezing" type="number" min="0" defaultValue={values.daysAfterFreezing} /></label>
          <label className="field">ימים אחרי הפשרה<input name="daysAfterThawing" type="number" min="0" defaultValue={values.daysAfterThawing} /></label>
        </div>
        {!values.id ? (
          <div className="form-grid">
            <label className="field">כמות התחלתית במלאי (אופציונלי)<input name="initialQuantity" type="number" step="any" min="0" /></label>
            <label className="field">תפוגה של הכמות ההתחלתית<DateField name="initialBestBefore" /></label>
          </div>
        ) : null}
        <label className="field">הערות<textarea name="notes" defaultValue={values.notes} rows={3} /></label>
      </div>

      {state && !state.ok ? <div className="alert-banner"><div className="fs12" style={{ color: "var(--danger)" }}>{state.message}</div></div> : null}
      <div className="row-center" style={{ gap: 8 }}>
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "שומרים..." : "שמירה"}</button>
        <Link href={values.id ? "/products/" + values.id : "/catalog"} className="btn btn-secondary">ביטול</Link>
      </div>
    </form>
  );
}
