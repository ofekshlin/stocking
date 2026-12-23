"use client";

import { useActionState } from "react";
import { createInvitationAction, type ActionState } from "@/app/household-actions";
import { useDemoStore } from "@/components/demo-store";

export function InviteForm({ householdId }: { householdId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createInvitationAction, {});
  const { showToast } = useDemoStore();
  return (
    <form action={action} className="col" style={{ gap: 8 }}>
      <input type="hidden" name="householdId" value={householdId} />
      <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
        <input name="email" type="email" className="input" placeholder="אימייל (לא חובה, להזמנה אישית)" style={{ flex: 1, minWidth: 180 }} dir="ltr" />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? "יוצרים..." : "יצירת קישור הזמנה"}</button>
      </div>
      {state.error ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.error}</div> : null}
      {state.inviteUrl ? (
        <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
          <input className="input" readOnly value={state.inviteUrl} dir="ltr" style={{ flex: 1, minWidth: 180 }} aria-label="קישור הזמנה" />
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(state.inviteUrl ?? "");
                showToast("קישור ההזמנה הועתק");
              } catch {
                showToast("העתיקו את הקישור ידנית");
              }
            }}
          >
            העתקה
          </button>
        </div>
      ) : null}
    </form>
  );
}
