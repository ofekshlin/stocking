"use client";

import { useActionState, useState } from "react";
import { Download } from "lucide-react";
import { applyNotionAction, parseNotionAction, type ImportState } from "@/app/data-actions";
import { FileField } from "@/components/ui/file-field";
import type { ImportTarget } from "@/lib/notion-import";

const TARGETS: [ImportTarget, string][] = [
  ["shopping", "רשימת קניות"],
  ["stock", "מלאי (מוצרים וכמות)"],
  ["equipment", "ציוד ומכשירים"],
  ["custom_list", "רשימה מותאמת במשק הבית"],
];

export function NotionImport() {
  const [state, action, pending] = useActionState<ImportState | null, FormData>(parseNotionAction, null);
  const [applyState, apply, applying] = useActionState<ImportState | null, FormData>(applyNotionAction, null);
  const [choice, setChoice] = useState<Record<number, { target: ImportTarget; include: boolean; listId: string }>>({});

  const sources = applyState?.done ? undefined : state?.sources;

  const payload = JSON.stringify(
    (sources ?? []).map((s, i) => ({
      target: choice[i]?.target ?? s.suggestedTarget,
      include: choice[i]?.include ?? true,
      listId: choice[i]?.listId || null,
      name: s.suggestedName,
      rows: s.rows,
    })),
  );

  return (
    <div className="card col" style={{ gap: 10 }}>
      <div className="card-title"><span>ייבוא מ־Notion</span><Download size={16} strokeWidth={1.85} aria-hidden /></div>
      <div className="fs12 sec">
        ב־Notion: תפריט ⋯ ← Export ← בחרו Markdown &amp; CSV או CSV, והעלו כאן את קובץ ה־ZIP, CSV או Markdown.
        מתאים לרשימות כמו Groceries List, רשימת הקניות של ״זוגי״ ו־Stayed at Home.
      </div>
      <form action={action} className="col" style={{ gap: 8 }}>
        <FileField name="file" accept=".zip,.csv,.md,.txt,.html,application/zip,text/csv,text/markdown" label="קובץ ייצוא מ־Notion" buttonText="בחירת קובץ ייצוא" />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? "קוראים..." : "קריאת הקובץ"}</button>
      </form>
      {state && !state.ok ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.message}</div> : null}
      {applyState ? <div className="fs12" style={{ color: applyState.ok ? "var(--primary-ink)" : "var(--danger)" }}>{applyState.message}</div> : null}

      {sources?.length ? (
        <form action={apply} className="col" style={{ gap: 10 }}>
          <input type="hidden" name="payload" value={payload} />
          {sources.map((s, i) => {
            const target = choice[i]?.target ?? s.suggestedTarget;
            return (
              <div key={s.fileName + i} className="col" style={{ gap: 6, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 12 }}>
                <label className="row-center fs13 fw6" style={{ gap: 8 }}>
                  <input type="checkbox" checked={choice[i]?.include ?? true} onChange={(e) => setChoice((c) => ({ ...c, [i]: { target, include: e.target.checked, listId: c[i]?.listId ?? "" } }))} style={{ width: 18, height: 18, accentColor: "var(--primary)" }} />
                  {s.suggestedName} <span className="muted fs11">· {s.rows.length} פריטים</span>
                </label>
                <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
                  <select className="input" aria-label={"יעד ייבוא של " + s.suggestedName} value={target} onChange={(e) => setChoice((c) => ({ ...c, [i]: { target: e.target.value as ImportTarget, include: c[i]?.include ?? true, listId: c[i]?.listId ?? "" } }))} style={{ width: 210 }}>
                    {TARGETS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                  {target === "shopping" ? (
                    <select className="input" aria-label="רשימת יעד" value={choice[i]?.listId ?? ""} onChange={(e) => setChoice((c) => ({ ...c, [i]: { target, include: c[i]?.include ?? true, listId: e.target.value } }))} style={{ width: 200 }}>
                      <option value="">רשימה חדשה: {s.suggestedName}</option>
                      {(state?.lists ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  ) : null}
                </div>
                <div className="fs11 muted" style={{ maxHeight: 90, overflow: "auto" }}>
                  {s.rows.slice(0, 40).map((r) => (r.quantity ? r.quantity + " × " : "") + r.name).join(" · ")}
                  {s.rows.length > 40 ? " · ..." : ""}
                </div>
              </div>
            );
          })}
          <button type="submit" className="btn btn-primary" disabled={applying} style={{ alignSelf: "flex-start" }}>{applying ? "מייבאים..." : "ייבוא הרשימות שנבחרו"}</button>
        </form>
      ) : null}
    </div>
  );
}
