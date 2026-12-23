"use client";

import { useActionState } from "react";
import { importRecipeAction, type RecipeActionResult } from "@/app/recipe-actions";
import { RecipeForm, type RecipeDraft } from "./recipe-form";

export function RecipeImport({ products, units, allergens }: { products: { id: string; name: string }[]; units: { id: string; name: string }[]; allergens: string[] }) {
  const [state, action, pending] = useActionState<RecipeActionResult | null, FormData>(importRecipeAction, null);
  let draft: (RecipeDraft & { ingredients?: (RecipeDraft["ingredients"] extends (infer T)[] | undefined ? T : never)[] }) | null = null;
  if (state?.ok && state.draft) {
    try { draft = JSON.parse(state.draft); } catch { draft = null; }
  }
  return (
    <div className="col" style={{ gap: 12 }}>
      <form action={action} className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>ייבוא מתכון</span></div>
        <label className="field">קישור למתכון<input className="input" dir="ltr" type="url" name="url" placeholder="https://..." /></label>
        <label className="field">או הדביקו את טקסט המתכון (שם, מצרכים, אופן ההכנה)<textarea className="input" name="text" rows={6} placeholder={"שקשוקה\nמצרכים\n4 ביצים\n..."} /></label>
        <label className="field">
          או צילום של מתכון / מנה <span className="chip warn" style={{ alignSelf: "flex-start" }}>דורש ספק AI</span>
          <input className="input" type="file" name="file" accept="image/*" />
        </label>
        <div className="fs12 sec">קישורים לאתרי מתכונים נקראים מנתוני המתכון המובנים בדף. מסרטונים אפשר להעתיק את התיאור ולהדביק כטקסט. לפני שמירה תמיד מוצגת טיוטה לבדיקה.</div>
        <button type="submit" className="btn btn-primary" disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? "קוראים..." : "קריאת המתכון"}</button>
        {state && !state.ok ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.message}</div> : null}
      </form>
      {draft ? (
        <>
          <div className="alert-banner"><div className="fs12">טיוטה מהייבוא. בדקו את המצרכים וההוראות ושמרו.</div></div>
          <RecipeForm draft={draft} products={products} units={units} allergens={allergens} />
        </>
      ) : null}
    </div>
  );
}
