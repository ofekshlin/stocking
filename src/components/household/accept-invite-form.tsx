"use client";

import { useActionState } from "react";
import { acceptInvitationAction, type ActionState } from "@/app/household-actions";

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(acceptInvitationAction, {});
  return (
    <form action={action} className="col" style={{ gap: 10 }}>
      <input type="hidden" name="token" value={token} />
      <p className="fs13 sec">הוזמנתם להצטרף לבית. לחצו כדי להצטרף.</p>
      {state.error ? <div className="fs12" style={{ color: "var(--danger)" }}>{state.error}</div> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "מצטרפים..." : "הצטרפות"}</button>
    </form>
  );
}
