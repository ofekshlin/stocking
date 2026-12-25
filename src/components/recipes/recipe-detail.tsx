"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChefHat, Pencil, ShoppingCart, Trash2 } from "lucide-react";
import { addMissingAction, cookRecipeAction, deleteRecipeAction } from "@/app/recipe-actions";
import { useDemoStore } from "@/components/demo-store";
import type { RecipeView } from "@/lib/recipes";

const STATUS: Record<string, { label: string; tone: string }> = {
  have: { label: "יש בבית", tone: "ok" },
  partial: { label: "חסר חלקית", tone: "warn" },
  missing: { label: "חסר", tone: "danger" },
  unlinked: { label: "לא מקושר למוצר", tone: "neutral" },
};
const KASHRUT: Record<string, string> = { meat: "בשרי", dairy: "חלבי", pareve: "פרווה" };

export function RecipeDetail({ r, conflict }: { r: RecipeView; conflict: string | null }) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const [servings, setServings] = useState<number>(r.servings ?? 1);
  const factor = r.servings ? servings / r.servings : 1;

  const call = (action: (fd: FormData) => Promise<{ message: string }>) => {
    const fd = new FormData();
    fd.set("recipeId", r.id);
    fd.set("servings", String(servings));
    start(async () => showToast((await action(fd)).message));
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <Link href="/recipes" className="btn btn-secondary btn-sm">→ כל המתכונים</Link>
        <div className="row-center" style={{ gap: 6 }}>
          <Link href={"/recipes/" + r.id + "/edit"} className="btn btn-secondary btn-sm"><Pencil size={14} strokeWidth={1.85} aria-hidden /> עריכה</Link>
          <form action={deleteRecipeAction} onSubmit={(e) => { if (!window.confirm("למחוק את המתכון?")) e.preventDefault(); }}>
            <input type="hidden" name="id" value={r.id} />
            <button type="submit" className="btn btn-danger-soft btn-sm"><Trash2 size={14} strokeWidth={1.85} aria-hidden /> מחיקה</button>
          </form>
        </div>
      </div>

      <div className="card col" style={{ gap: 10 }}>
        <div className="row-center" style={{ gap: 12 }}>
          {r.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.imageUrl} alt="" style={{ width: 72, height: 72, borderRadius: 16, objectFit: "cover" }} />
          ) : (
            <div className="prod-thumb" style={{ width: 64, height: 64, fontSize: 34 }} aria-hidden>{r.emoji || "🍽️"}</div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className="fw7" style={{ margin: 0, fontSize: 20 }}>{r.title}</h2>
            <div className="fs12 sec">{r.prepMinutes ? "⏱ " + r.prepMinutes + " דק׳ · " : ""}{r.servings ? "🍽 " + r.servings + " מנות" : ""}</div>
            {r.description ? <div className="fs12 sec" style={{ marginTop: 4 }}>{r.description}</div> : null}
          </div>
        </div>
        <div className="prod-chips">
          <span className={"chip " + (r.matchPercent >= 100 ? "ok" : r.matchPercent >= 60 ? "warn" : "danger")}>{r.ingredients.length ? r.matchPercent + "% מהמצרכים בבית" : "ללא מצרכים"}</span>
          {r.kashrut !== "unknown" ? <span className="chip accent">{KASHRUT[r.kashrut]}</span> : null}
          {r.vegan ? <span className="chip ok">טבעוני</span> : r.vegetarian ? <span className="chip ok">צמחוני</span> : null}
          {r.allergens.map((a) => <span key={a} className="chip warn">מכיל {a}</span>)}
          {r.tags.map((t) => <span key={t} className="chip neutral">{t}</span>)}
          {conflict ? <span className="chip danger">לא מתאים להעדפות: {conflict}</span> : null}
        </div>
        {r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="fs11 muted" dir="ltr" style={{ overflowWrap: "anywhere" }}>{r.sourceUrl}</a> : null}
        <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
          <label className="row-center fs12" style={{ gap: 6 }}>
            מנות
            <input className="input" type="number" min="1" value={servings} onChange={(e) => setServings(Math.max(1, Number(e.target.value) || 1))} style={{ width: 70 }} aria-label="מספר מנות" />
          </label>
          <Link href={"/recipes/" + r.id + "/cook?servings=" + servings} className="btn btn-primary btn-sm"><ChefHat size={14} strokeWidth={1.85} aria-hidden /> מצב מטבח</Link>
          <button type="button" className="btn btn-soft btn-sm" disabled={pending || !r.missingCount} onClick={() => call(addMissingAction)}>
            <ShoppingCart size={14} strokeWidth={1.85} aria-hidden /> {r.missingCount ? "הוסף " + r.missingCount + " חסרים לקניות" : "אין חסרים"}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => { if (window.confirm("להוריד את המצרכים של המתכון מהמלאי?")) call(cookRecipeAction); }}>בישלתי – עדכן מלאי</button>
        </div>
      </div>

      <div className="wide-split">
        <div className="card col" style={{ gap: 8 }}>
          <div className="card-title"><span>מצרכים</span>{factor !== 1 ? <span className="fs11 muted">מותאם ל־{servings} מנות</span> : null}</div>
          {r.ingredients.length ? r.ingredients.map((i) => (
            <div key={i.id} className="list-row" style={{ padding: "8px 10px" }}>
              <span style={{ fontSize: 18 }} aria-hidden>{i.emoji || "🥄"}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="fs13 fw6">{i.productId ? <Link href={"/products/" + i.productId}>{i.name}</Link> : i.name}{i.optional ? <span className="muted fs11"> (לא חובה)</span> : null}</div>
                <div className="fs11 muted">
                  {i.quantity ? Math.round(i.quantity * factor * 100) / 100 + " " + (i.unitName ?? "") : ""}
                  {i.productId && i.available > 0 ? (i.quantity ? " · " : "") + "במלאי: " + i.available : ""}
                </div>
              </div>
              <span className={"chip " + STATUS[i.status].tone}>{STATUS[i.status].label}</span>
            </div>
          )) : <div className="fs12 muted">לא הוזנו מצרכים.</div>}
        </div>
        <div className="card col" style={{ gap: 8 }}>
          <div className="card-title"><span>אופן ההכנה</span></div>
          {r.steps.length ? (
            <ol className="col" style={{ gap: 8, paddingInlineStart: 20, margin: 0 }}>
              {r.steps.map((s, i) => <li key={i} className="fs13">{s}</li>)}
            </ol>
          ) : <div className="fs12 muted">לא הוזנו הוראות הכנה.</div>}
        </div>
      </div>
    </div>
  );
}
