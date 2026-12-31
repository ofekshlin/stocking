"use client";

import { useActionState, useState } from "react";
import { renameHouseholdAction, type ActionState } from "@/app/household-actions";
import { HOUSEHOLD_NAME_MAX_LENGTH } from "@/lib/household-name";

export function RenameHouseholdForm({ householdId, name }: { householdId: string; name: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(renameHouseholdAction, {});
  const [value, setValue] = useState(name);
  const [previousName, setPreviousName] = useState(name);
  const [edited, setEdited] = useState(false);

  if (previousName !== name) {
    setPreviousName(name);
    setValue(name);
  }

  return (
    <form action={(formData) => { setEdited(false); action(formData); }} className="col" style={{ gap: 8 }} dir="rtl">
      <input type="hidden" name="householdId" value={householdId} />
      <label className="field">
        שם הבית
        <input
          name="name"
          className="input"
          value={value}
          onChange={(e) => { setValue(e.target.value); setEdited(true); }}
          maxLength={HOUSEHOLD_NAME_MAX_LENGTH}
          required
          dir="auto"
          style={{ textAlign: "right", fontSize: 16, minHeight: 44 }}
        />
      </label>
      <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="submit" className="btn btn-secondary btn-sm stack-phone-full" style={{ minHeight: 40 }} disabled={pending}>
          {pending ? "שומרים..." : "שמירת שם הבית"}
        </button>
        {!edited && state.success ? <span className="fs12" role="status" style={{ color: "var(--primary-ink)" }}>{state.success}</span> : null}
        {!edited && state.error ? <span className="fs12" role="alert" style={{ color: "var(--danger)" }}>{state.error}</span> : null}
      </div>
    </form>
  );
}
