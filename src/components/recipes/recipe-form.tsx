"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { saveRecipeAction, type RecipeActionResult } from "@/app/recipe-actions";

export interface IngredientDraft {
  name: string;
  productId?: string | null;
  quantity?: number | null;
  unitId?: string | null;
  optional?: boolean;
}

export interface RecipeDraft {
  id?: string;
  title?: string;
  description?: string | null;
  instructions?: string | null;
  servings?: number | null;
  prepMinutes?: number | null;
  imageUrl?: string | null;
  sourceUrl?: string | null;
  tags?: string[];
  emoji?: string | null;
  kashrut?: string;
  vegetarian?: boolean;
  vegan?: boolean;
  allergens?: string[];
  ingredients?: IngredientDraft[];
}

const EMOJIS = ["🍽️", "🍲", "🥗", "🍝", "🍳", "🥘", "🍛", "🥪", "🍕", "🐟", "🍰", "🥞"];

export function RecipeForm({
  draft,
  products,
  units,
  allergens,
}: {
  draft: RecipeDraft;
  products: { id: string; name: string }[];
  units: { id: string; name: string }[];
  allergens: string[];
}) {
  const [state, action, pending] = useActionState<RecipeActionResult | null, FormData>(saveRecipeAction, null);
  const [ingredients, setIngredients] = useState<IngredientDraft[]>(draft.ingredients?.length ? draft.ingredients : [{ name: "" }]);
  const [emoji, setEmoji] = useState(draft.emoji ?? "🍽️");

  const setIng = (idx: number, patch: Partial<IngredientDraft>) => setIngredients((list) => list.map((i, j) => (j === idx ? { ...i, ...patch } : i)));

  return (
    <form action={action} className="card col" style={{ gap: 12 }}>
      {draft.id ? <input type="hidden" name="id" value={draft.id} /> : null}
      <input type="hidden" name="ingredients" value={JSON.stringify(ingredients.filter((i) => i.name.trim() || i.productId))} />
      <input type="hidden" name="emoji" value={emoji} />
      {draft.sourceUrl ? <input type="hidden" name="sourceUrl" value={draft.sourceUrl} /> : null}

      <div className="form-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <label className="field" style={{ gridColumn: "1 / -1" }}>שם המתכון<input className="input" name="title" defaultValue={draft.title ?? ""} required maxLength={120} /></label>
        <label className="field">מספר מנות<input className="input" name="servings" type="number" min="1" defaultValue={draft.servings ?? ""} /></label>
        <label className="field">זמן הכנה (דקות)<input className="input" name="prepMinutes" type="number" min="1" defaultValue={draft.prepMinutes ?? ""} /></label>
        <label className="field">
          כשרות
          <select className="input" name="kashrut" defaultValue={draft.kashrut ?? "unknown"}>
            <option value="unknown">לא צוין</option>
            <option value="meat">בשרי</option>
            <option value="dairy">חלבי</option>
            <option value="pareve">פרווה</option>
          </select>
        </label>
        <label className="field">תגיות (מופרדות בפסיק)<input className="input" name="tags" defaultValue={(draft.tags ?? []).join(", ")} /></label>
      </div>

      <div className="field">
        אימוג׳י
        <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
          {EMOJIS.map((e) => (
            <button key={e} type="button" className={"emoji-choice" + (emoji === e ? " active" : "")} aria-pressed={emoji === e} onClick={() => setEmoji(e)} style={emoji === e ? { borderColor: "var(--primary)", background: "var(--primary-soft)" } : undefined}>{e}</button>
          ))}
        </div>
      </div>

      <label className="field">תיאור קצר<input className="input" name="description" defaultValue={draft.description ?? ""} /></label>
      <label className="field">תמונה (קישור https)<input className="input" dir="ltr" name="imageUrl" defaultValue={draft.imageUrl ?? ""} placeholder="https://..." /></label>

      <div className="col" style={{ gap: 6 }}>
        <div className="fw7 fs13">מצרכים</div>
        {ingredients.map((ing, idx) => (
          <div key={idx} className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
            <input className="input" value={ing.name} onChange={(e) => setIng(idx, { name: e.target.value })} placeholder="מצרך" aria-label="מצרך" style={{ flex: "2 1 140px", minWidth: 0 }} />
            <input className="input" type="number" step="any" min="0" value={ing.quantity ?? ""} onChange={(e) => setIng(idx, { quantity: e.target.value ? Number(e.target.value) : null })} placeholder="כמות" aria-label="כמות" style={{ width: 76 }} />
            <select className="input" value={ing.unitId ?? ""} onChange={(e) => setIng(idx, { unitId: e.target.value || null })} aria-label="יחידה" style={{ width: 100 }}>
              <option value="">יחידה</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <select className="input" value={ing.productId ?? ""} onChange={(e) => setIng(idx, { productId: e.target.value || null })} aria-label="מוצר בקטלוג" style={{ flex: "1 1 140px", minWidth: 0 }}>
              <option value="">קישור אוטומטי למוצר</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <label className="row-center fs11" style={{ gap: 4 }}><input type="checkbox" checked={Boolean(ing.optional)} onChange={(e) => setIng(idx, { optional: e.target.checked })} /> לא חובה</label>
            <button type="button" className="icon-btn" aria-label="הסרת מצרך" onClick={() => setIngredients((l) => l.filter((_, j) => j !== idx))}><Trash2 size={15} strokeWidth={1.85} aria-hidden /></button>
          </div>
        ))}
        <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setIngredients((l) => [...l, { name: "" }])}><Plus size={14} strokeWidth={1.85} aria-hidden /> מצרך</button>
      </div>

      <label className="field">הוראות הכנה (שלב בכל שורה)<textarea className="input" name="instructions" rows={7} defaultValue={draft.instructions ?? ""} /></label>

      <div className="row-center" style={{ gap: 12, flexWrap: "wrap" }}>
        <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="vegetarian" value="1" defaultChecked={draft.vegetarian} /> צמחוני</label>
        <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="vegan" value="1" defaultChecked={draft.vegan} /> טבעוני</label>
      </div>
      <div className="row-center" style={{ gap: 10, flexWrap: "wrap" }}>
        <span className="fs12 sec">מכיל אלרגנים:</span>
        {allergens.map((a) => (
          <label key={a} className="row-center fs12" style={{ gap: 5 }}><input type="checkbox" name="allergens" value={a} defaultChecked={draft.allergens?.includes(a)} /> {a}</label>
        ))}
      </div>

      {state && !state.ok ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.message}</div> : null}
      <button type="submit" className="btn btn-primary" disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? "שומרים..." : "שמירת המתכון"}</button>
    </form>
  );
}
