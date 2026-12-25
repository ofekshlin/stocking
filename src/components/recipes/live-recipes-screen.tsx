"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Plus, ShoppingCart, Sparkles, Upload } from "lucide-react";
import { useSearch } from "@/components/app-shell";
import { useDemoStore } from "@/components/demo-store";
import { addMissingAction, addWeekMissingAction, saveFoodPreferencesAction, setMealAction } from "@/app/recipe-actions";
import type { FoodPreferences, RecipeView } from "@/lib/recipes";

export interface PlanEntry {
  id: string;
  date: string;
  meal: string;
  recipeId: string | null;
  title: string | null;
  servings: number | null;
}

type Suggestion = RecipeView & { score: number; conflict: string | null };

const MEALS: { id: string; label: string }[] = [
  { id: "breakfast", label: "בוקר" },
  { id: "lunch", label: "צהריים" },
  { id: "dinner", label: "ערב" },
];
const DAY_NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const KASHRUT: Record<string, string> = { meat: "בשרי", dairy: "חלבי", pareve: "פרווה" };

function cover(r: RecipeView) {
  if (r.imageUrl) return { backgroundImage: "url(" + r.imageUrl + ")", backgroundSize: "cover", backgroundPosition: "center" };
  return { background: "linear-gradient(135deg, var(--primary-soft), var(--accent-soft))" };
}

function matchTone(p: number) {
  return p >= 100 ? "ok" : p >= 60 ? "warn" : "danger";
}

export function RecipeCard({ r, conflict }: { r: RecipeView; conflict?: string | null }) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  const addMissing = () => {
    const fd = new FormData();
    fd.set("recipeId", r.id);
    start(async () => showToast((await addMissingAction(fd)).message));
  };
  return (
    <div className="card col recipe-card" style={{ gap: 9 }}>
      <Link href={"/recipes/" + r.id} className="recipe-cover" style={{ ...cover(r), textDecoration: "none" }}>
        <span className={"chip " + matchTone(r.matchPercent)} style={{ alignSelf: "flex-start" }}>
          {r.ingredients.length ? (r.matchPercent >= 100 ? "יש הכל בבית" : r.matchPercent + "% מהמצרכים") : "ללא מצרכים"}
        </span>
        {r.imageUrl ? null : <span className="rc-emoji" aria-hidden>{r.emoji || "🍽️"}</span>}
      </Link>
      <div>
        <div className="fw7 fs14"><Link href={"/recipes/" + r.id}>{r.title}</Link></div>
        <div className="fs11 sec" style={{ marginTop: 2 }}>
          {r.prepMinutes ? "⏱ " + r.prepMinutes + " דק׳" : ""}{r.prepMinutes && r.servings ? " · " : ""}{r.servings ? "🍽 " + r.servings + " מנות" : ""}
        </div>
      </div>
      <div className="prod-chips">
        {r.kashrut !== "unknown" ? <span className="chip accent">{KASHRUT[r.kashrut]}</span> : null}
        {r.vegan ? <span className="chip ok">טבעוני</span> : r.vegetarian ? <span className="chip ok">צמחוני</span> : null}
        {r.expiringUsed ? <span className="chip warn">משתמש ב־{r.expiringUsed} שעומדים לפוג</span> : null}
        {r.tags.slice(0, 2).map((t) => <span key={t} className="chip neutral">{t}</span>)}
        {conflict ? <span className="chip danger">{conflict}</span> : null}
      </div>
      <div className="row-between" style={{ marginTop: "auto", paddingTop: 6, borderTop: "1px solid var(--border)", gap: 6 }}>
        {r.missingCount === 0 && r.ingredients.length ? (
          <Link href={"/recipes/" + r.id + "/cook"} className="btn btn-primary btn-sm" style={{ flex: 1 }}>מצב מטבח</Link>
        ) : (
          <button type="button" className="btn btn-soft btn-sm" style={{ flex: 1 }} disabled={pending || !r.missingCount} onClick={addMissing}>
            <ShoppingCart size={13} strokeWidth={1.85} aria-hidden /> {r.missingCount ? "הוסף " + r.missingCount + " חסרים לקניות" : "לקניות"}
          </button>
        )}
      </div>
    </div>
  );
}

export function LiveRecipesScreen({
  recipes,
  suggestions,
  prefs,
  allergens,
  weekStart,
  days,
  today,
  entries,
}: {
  recipes: RecipeView[];
  suggestions: Suggestion[];
  prefs: FoodPreferences;
  allergens: string[];
  weekStart: string;
  days: string[];
  today: string;
  entries: PlanEntry[];
}) {
  const [tab, setTab] = useState(0);
  const [filter, setFilter] = useState(0);
  const [showPrefs, setShowPrefs] = useState(false);
  const { query } = useSearch();
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();

  const filters = ["עדיפות לתפוגה קרובה", "יש הכל בבית", "עד 30 דק׳", "צמחוני / טבעוני"];
  const visible = useMemo(() => {
    const q = query.trim();
    const list = recipes.filter((r) => {
      if (q && !(r.title.includes(q) || r.ingredients.some((i) => i.name.includes(q)))) return false;
      if (filter === 1 && !(r.ingredients.length && r.missingCount === 0)) return false;
      if (filter === 2 && !(r.prepMinutes !== null && r.prepMinutes <= 30)) return false;
      if (filter === 3 && !(r.vegetarian || r.vegan)) return false;
      return true;
    });
    if (filter === 0) list.sort((a, b) => b.expiringUsed - a.expiringUsed || b.matchPercent - a.matchPercent);
    return list;
  }, [recipes, query, filter]);

  const tabs = ["מה לבשל היום?", "ספר מתכונים (" + recipes.length + ")", "תפריט שבועי"];
  const shiftWeek = (n: number) => {
    const d = new Date(weekStart + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n * 7);
    return "/recipes?week=" + d.toISOString().slice(0, 10);
  };

  const weekView = (
    <div className="card col week-strip force-show" style={{ gap: 9 }}>
      <div className="card-title" style={{ flexWrap: "wrap", gap: 6 }}>
        <span className="row-center" style={{ gap: 6 }}>
          <Link href={shiftWeek(-1)} className="btn btn-secondary btn-sm" aria-label="שבוע קודם">→</Link>
          <span>תפריט שבועי · {days[0].slice(8, 10)}/{days[0].slice(5, 7)}–{days[6].slice(8, 10)}/{days[6].slice(5, 7)}</span>
          <Link href={shiftWeek(1)} className="btn btn-secondary btn-sm" aria-label="שבוע הבא">←</Link>
        </span>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          disabled={pending}
          onClick={() => {
            const fd = new FormData();
            fd.set("start", weekStart);
            start(async () => showToast((await addWeekMissingAction(fd)).message));
          }}
        >
          + הוסף חסרים לשבוע לקניות
        </button>
      </div>
      <div className="col" style={{ gap: 8 }}>
        {days.map((day, i) => (
          <div key={day} className="week-day-row" style={{ background: day === today ? "var(--primary-soft)" : "var(--surface-subtle)", borderRadius: 11, padding: "8px 10px" }}>
            <div className="fs12 fw7" style={{ marginBottom: 6 }}>{DAY_NAMES[i]} · {day.slice(8, 10)}/{day.slice(5, 7)}{day === today ? " · היום" : ""}</div>
            <div className="week-meals" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 6 }}>
              {MEALS.map((m) => {
                const e = entries.find((x) => x.date === day && x.meal === m.id);
                const r = e?.recipeId ? recipes.find((x) => x.id === e.recipeId) : undefined;
                return (
                  <label key={m.id} className="row-center fs12" style={{ gap: 6, minWidth: 0 }}>
                    <span className="muted" style={{ width: 44, flex: "0 0 auto" }}>{m.label}</span>
                    <select
                      className="input"
                      style={{ flex: 1, minWidth: 0, padding: "5px 8px", fontSize: 12.5 }}
                      value={e?.recipeId ?? (e?.title ? "__custom" : "")}
                      aria-label={m.label + " " + DAY_NAMES[i]}
                      disabled={pending}
                      onChange={(ev) => {
                        const v = ev.target.value;
                        if (v === "__custom") return;
                        let title: string | null = null;
                        if (v === "__note") {
                          title = window.prompt("מה אוכלים?")?.trim() || null;
                          if (!title) return;
                        }
                        const fd = new FormData();
                        fd.set("date", day);
                        fd.set("meal", m.id);
                        if (v && v !== "__note") fd.set("recipeId", v);
                        if (title) fd.set("title", title);
                        start(async () => showToast((await setMealAction(fd)).message));
                      }}
                    >
                      <option value="">+ בחר ארוחה</option>
                      {recipes.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                      <option value="__note">✏️ משהו אחר...</option>
                      {e?.title && !e.recipeId ? <option value="__custom">{e.title}</option> : null}
                    </select>
                    {r && r.missingCount ? <span className="chip warn" title="מצרכים חסרים">{r.missingCount}</span> : null}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
        <div className="seg" role="tablist">
          {tabs.map((t, i) => (
            <button key={t} type="button" role="tab" aria-selected={tab === i} className={"seg-item" + (tab === i ? " active" : "")} onClick={() => setTab(i)}>{t}</button>
          ))}
        </div>
        <div className="row-center" style={{ gap: 6 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPrefs((s) => !s)}>כשרות ורגישויות</button>
          <Link href="/recipes/import" className="btn btn-secondary btn-sm"><Upload size={14} strokeWidth={1.85} aria-hidden /> ייבוא</Link>
          <Link href="/recipes/new" className="btn btn-primary btn-sm"><Plus size={14} strokeWidth={1.85} aria-hidden /> מתכון חדש</Link>
        </div>
      </div>

      {showPrefs ? (
        <form
          className="card col"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => showToast((await saveFoodPreferencesAction(fd)).message));
          }}
        >
          <div className="card-title"><span>העדפות כשרות ורגישויות של הבית</span></div>
          <div className="row-center" style={{ gap: 12, flexWrap: "wrap" }}>
            <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="kosherOnly" value="1" defaultChecked={prefs.kosherOnly} /> רק מתכונים עם כשרות מצוינת</label>
            <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="vegetarian" value="1" defaultChecked={prefs.vegetarian} /> צמחוני</label>
            <label className="row-center fs12" style={{ gap: 6 }}><input type="checkbox" name="vegan" value="1" defaultChecked={prefs.vegan} /> טבעוני</label>
          </div>
          <div className="row-center" style={{ gap: 10, flexWrap: "wrap" }}>
            <span className="fs12 sec">להימנע מ:</span>
            {allergens.map((a) => (
              <label key={a} className="row-center fs12" style={{ gap: 5 }}><input type="checkbox" name="avoidAllergens" value={a} defaultChecked={prefs.avoidAllergens.includes(a)} /> {a}</label>
            ))}
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>שמירה</button>
        </form>
      ) : null}

      {tab === 0 ? (
        suggestions.length ? (
          <div className="recipe-grid">
            {suggestions.map((r) => <RecipeCard key={r.id} r={r} conflict={r.conflict} />)}
          </div>
        ) : (
          <div className="card col" style={{ gap: 10, alignItems: "center", textAlign: "center", padding: 24 }}>
            <Sparkles size={28} strokeWidth={1.6} aria-hidden />
            <div className="fw7">עדיין אין מתכונים</div>
            <div className="fs12 sec">הוסיפו מתכון או ייבאו מקישור, ואציע מה לבשל לפי מה שיש בבית.</div>
            <Link href="/recipes/new" className="btn btn-primary btn-sm">מתכון חדש</Link>
          </div>
        )
      ) : null}

      {tab === 1 ? (
        <>
          <div className="pills-row" role="tablist" aria-label="סינון מתכונים">
            {filters.map((f, i) => (
              <button key={f} type="button" role="tab" aria-selected={filter === i} className={"pill" + (filter === i ? " active" : "")} onClick={() => setFilter(i)}>{f}</button>
            ))}
          </div>
          {visible.length ? (
            <div className="recipe-grid">{visible.map((r) => <RecipeCard key={r.id} r={r} />)}</div>
          ) : (
            <div className="card fs12 muted" style={{ textAlign: "center" }}>לא נמצאו מתכונים מתאימים</div>
          )}
        </>
      ) : null}

      {tab === 2 ? weekView : (
        <div className="week-summary">
          <div className="card col" style={{ gap: 6 }}>
            <div className="card-title"><span>השבוע בתפריט</span><button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab(2)}>לתפריט המלא</button></div>
            <div className="fs12 sec">
              {entries.filter((e) => e.recipeId || e.title).length
                ? entries.filter((e) => e.recipeId || e.title).map((e) => (recipes.find((r) => r.id === e.recipeId)?.title ?? e.title)).join(" · ")
                : "עוד לא תוכננו ארוחות השבוע."}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
