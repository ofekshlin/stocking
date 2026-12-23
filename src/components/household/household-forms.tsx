"use client";

import { useActionState } from "react";
import { createHouseholdAction, joinByCodeAction, type ActionState } from "@/app/household-actions";

export function CreateHouseholdForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createHouseholdAction, {});
  return (
    <form action={action} className="col" style={{ gap: 10 }}>
      <label className="field">
        שם הבית
        <input name="name" className="input" placeholder="למשל: הבית של אופק" maxLength={60} required />
      </label>
      {state.error ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.error}</div> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "יוצרים..." : "יצירת בית"}</button>
    </form>
  );
}

export function JoinByCodeForm({ defaultCode }: { defaultCode?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(joinByCodeAction, {});
  return (
    <form action={action} className="col" style={{ gap: 10 }}>
      <label className="field">
        קוד הצטרפות
        <input name="code" className="input" placeholder="HOME-XXXX" defaultValue={defaultCode} dir="ltr" style={{ textAlign: "right" }} required />
      </label>
      {state.error ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.error}</div> : null}
      <button type="submit" className="btn btn-soft" disabled={pending}>{pending ? "מצטרפים..." : "הצטרפות לבית"}</button>
    </form>
  );
}
