"use client";

import { useMemo, useState } from "react";
import { Plus, ShoppingCart, Sparkles, Volume2 } from "lucide-react";
import { SAMPLE_RECIPES, type SampleRecipe } from "@/lib/sample-data";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";

const TABS = ["מה לבשל היום?", "ספר מתכונים (18)", "תפריט שבועי"];
const FILTERS = ["עדיפות לתפוגה קרובה", "יש הכל בבית", "עד 30 דק׳", "צמחוני / דגים"];

function RecipeCard({ r }: { r: SampleRecipe }) {
  const { showToast } = useDemoStore();
  return (
    <div className="card col recipe-card" style={{ gap: 9 }}>
      <div className="recipe-cover" style={{ background: r.cover }}>
        <span className={"chip " + r.matchTone} style={{ alignSelf: "flex-start" }}>{r.match}</span>
        <span className="rc-emoji" aria-hidden>{r.emoji}</span>
      </div>
      <div>
        <div className="fw7 fs14">{r.title}</div>
        <div className="fs11 sec" style={{ marginTop: 2 }}>⏱ {r.time} · 🍽 {r.servings}</div>
      </div>
      <div className="prod-chips">
        <span className="chip accent">{r.tag}</span>
      </div>
      <div className="row-between" style={{ marginTop: "auto", paddingTop: 6, borderTop: "1px solid var(--border)" }}>
        {r.missing === 0 ? (
          <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => showToast("מצב מטבח ייפתח עבור: " + r.title)}><Volume2 size={13} strokeWidth={1.85} aria-hidden /> מצב מטבח</button>
        ) : (
          <button type="button" className="btn btn-soft btn-sm" style={{ flex: 1 }} onClick={() => showToast(r.missing + " מצרכים חסרים נוספו לרשימת הקניות (הדגמה)")}><ShoppingCart size={13} strokeWidth={1.85} aria-hidden /> הוסף {r.missing} חסרים לקניות</button>
        )}
      </div>
    </div>
  );
}

export function RecipesScreen() {
  const [tab, setTab] = useState(0);
  const [filter, setFilter] = useState(0);
  const { query } = useSearch();
  const { showToast } = useDemoStore();

  const recipes = useMemo(() => {
    const q = query.trim();
    return SAMPLE_RECIPES.filter((r) => (!q || r.title.includes(q)) && (filter !== 1 || r.missing === 0));
  }, [query, filter]);

  return (
    <>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <div className="seg" role="tablist">
          {TABS.map((t, i) => (
            <button key={t} type="button" role="tab" aria-selected={tab === i} className={"seg-item" + (tab === i ? " active" : "")} onClick={() => setTab(i)}>{t}</button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-sm not-phone" onClick={() => showToast("ייבוא מתכון מקישור, סרטון או צילום יתווסף בהמשך")}>
          <Plus size={14} strokeWidth={1.85} aria-hidden /> ייבוא מתכון (קישור / סרטון / צילום)
        </button>
      </div>

      {tab === 2 ? null : (
        <div className="pills-row">
          {FILTERS.map((f, i) => (
            <button key={f} type="button" className={"pill" + (filter === i ? " active" : "")} onClick={() => setFilter(i)}>
              {i === 0 ? <Sparkles size={13} strokeWidth={1.85} aria-hidden /> : null} {f}
            </button>
          ))}
        </div>
      )}

      {tab !== 2 ? (
        <div className="recipe-grid">
          {recipes.map((r, idx) => (
            <div key={r.id} className={idx === 2 ? "recipe-third" : undefined} style={{ display: "contents" }}>
              <RecipeCard r={r} />
            </div>
          ))}
        </div>
      ) : null}

      <div className={"card col week-strip" + (tab === 2 ? " force-show" : "")} style={{ gap: 9 }}>
        <div className="card-title">
          <span>תפריט שבועי</span>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => showToast("המצרכים החסרים לשבוע נוספו לקניות (הדגמה)")}>+ הוסף חסרים לשבוע לקניות</button>
        </div>
        <div className="grid-4 week-days" style={{ gap: 8 }}>
          <div style={{ background: "var(--surface-subtle)", borderRadius: 11, padding: "8px 10px" }}><div className="fs11 muted">רביעי · היום</div><div className="fs13 fw6" style={{ marginTop: 2 }}>שקשוקה שרי</div></div>
          <div style={{ background: "var(--surface-subtle)", borderRadius: 11, padding: "8px 10px" }}><div className="fs11 muted">חמישי</div><div className="fs13 fw6" style={{ marginTop: 2 }}>פסטה שמנת</div></div>
          <div style={{ background: "var(--surface-subtle)", borderRadius: 11, padding: "8px 10px" }}><div className="fs11 muted">שישי</div><div className="fs13 fw6" style={{ marginTop: 2 }}>סלמון בתנור</div></div>
          <div style={{ background: "var(--surface-subtle)", borderRadius: 11, padding: "8px 10px", border: "1px dashed var(--border-strong)" }}><div className="fs11 muted">שבת</div><div className="fs12 muted" style={{ marginTop: 2 }}>+ בחר ארוחה</div></div>
        </div>
      </div>
    </>
  );
}
