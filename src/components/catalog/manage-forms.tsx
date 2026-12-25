"use client";

// Small forms for catalog management lists (locations, categories, units, conversions, parents, stores).
import { useActionState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { catalogManageAction, type StockActionResult } from "@/app/stock-actions";
import { useDemoStore } from "@/components/demo-store";

export function ManageForm({ children, className, resetOnSuccess = true }: { children: ReactNode; className?: string; resetOnSuccess?: boolean }) {
  const [state, action, pending] = useActionState<StockActionResult | null, FormData>(catalogManageAction, null);
  const { showToast } = useDemoStore();
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef<StockActionResult | null>(null);
  useEffect(() => {
    if (state && state !== last.current) {
      last.current = state;
      if (!state.ok) showToast(state.message);
      else if (resetOnSuccess) ref.current?.reset();
    }
  }, [state, showToast, resetOnSuccess]);
  return (
    <form ref={ref} action={action} className={className ?? "row-center"} style={{ gap: 6, flexWrap: "wrap" }} aria-busy={pending}>
      {children}
    </form>
  );
}

export function OpButton({ op, id, children, className, confirm, label }: { op: string; id: string; children: ReactNode; className?: string; confirm?: string; label?: string }) {
  return (
    <ManageForm resetOnSuccess={false} className="inline-form">
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        className={className ?? "chip neutral"}
        aria-label={label}
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {children}
      </button>
    </ManageForm>
  );
}
