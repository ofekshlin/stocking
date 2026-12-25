"use client";

import { useActionState, useState } from "react";
import { quickAddAction, type StockActionResult } from "@/app/stock-actions";
import type { QuickAddGroup } from "@/lib/catalog-defaults";

export function QuickAdd({ groups, existing }: { groups: QuickAddGroup[]; existing: string[] }) {
  const [state, action, pending] = useActionState<StockActionResult | null, FormData>(quickAddAction, null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const have = new Set(existing);

  const toggle = (name: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <form action={action} className="col" style={{ gap: 12 }}>
      {groups.map((g) => {
        const available = g.items.filter((i) => !have.has(i.name));
        return (
          <div className="card col" key={g.id} style={{ gap: 10 }}>
            <div className="card-title">
              <span>{g.title}</span>
              {available.length ? (
                <button
                  type="button"
                  className="chip primary"
                  onClick={() =>
                    setSelected((s) => {
                      const next = new Set(s);
                      const all = available.every((i) => next.has(i.name));
                      for (const i of available) {
                        if (all) next.delete(i.name);
                        else next.add(i.name);
                      }
                      return next;
                    })
                  }
                >
                  בחירת הכל
                </button>
              ) : null}
            </div>
            <div className="quick-grid">
              {g.items.map((i) => {
                const exists = have.has(i.name);
                const on = selected.has(i.name);
                return (
                  <label key={i.name} className={"quick-item" + (on ? " active" : "") + (exists ? " exists" : "")}>
                    <input type="checkbox" name="item" value={i.name} checked={on} disabled={exists} onChange={() => toggle(i.name)} className="sr-only" />
                    <span style={{ fontSize: 22 }} aria-hidden>{i.emoji}</span>
                    <span className="fs12 fw6">{i.name}</span>
                    <span className="fs11 muted">{exists ? "כבר בקטלוג" : i.location}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
      {state ? <div className="alert-banner"><div className="fs12" style={{ color: state.ok ? "var(--primary-ink)" : "var(--danger)" }}>{state.message}</div></div> : null}
      <div className="quick-bar">
        <button type="submit" className="btn btn-primary" disabled={pending || selected.size === 0}>
          {pending ? "מוסיפים..." : "הוספה לקטלוג" + (selected.size ? " (" + selected.size + ")" : "")}
        </button>
      </div>
    </form>
  );
}
