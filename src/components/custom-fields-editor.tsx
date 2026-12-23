"use client";

import Link from "next/link";
import { useTransition } from "react";
import { setCustomValueAction } from "@/app/home-actions";
import { useDemoStore } from "@/components/demo-store";
import { DateField } from "@/components/ui/date-field";

export interface CustomFieldValue {
  id: string;
  name: string;
  fieldType: string;
  value: string;
}

/** Entering custom field values on an item (SHL-133): product, equipment, chore or task. */
export function CustomFieldsEditor({
  entityId,
  fields,
  title = "שדות מותאמים",
  compact,
}: {
  entityId: string;
  fields: CustomFieldValue[];
  title?: string;
  compact?: boolean;
}) {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();
  if (!fields.length) return null;

  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    for (const f of fields) if (f.fieldType === "checkbox" && !fd.has("field:" + f.id)) fd.set("field:" + f.id, "0");
    start(async () => showToast((await setCustomValueAction(fd)).message));
  };

  return (
    <form className={compact ? "col" : "card col"} style={{ gap: 8 }} onSubmit={save}>
      <input type="hidden" name="entityId" value={entityId} />
      <div className={compact ? "row-between" : "card-title"}>
        <span className={compact ? "fs12 fw7" : undefined}>{title}</span>
        <Link href="/household" className="fs11" style={{ color: "var(--primary-ink)" }}>ניהול שדות</Link>
      </div>
      <div className="form-grid">
        {fields.map((f) => {
          const name = "field:" + f.id;
          if (f.fieldType === "checkbox") {
            return (
              <label key={f.id} className="row-center fs12" style={{ gap: 8, alignSelf: "end", paddingBottom: 8 }}>
                <input type="checkbox" name={name} value="1" defaultChecked={f.value === "1"} style={{ width: 18, height: 18, accentColor: "var(--primary)" }} />
                {f.name}
              </label>
            );
          }
          return (
            <label key={f.id} className="field">
              {f.name}
              {f.fieldType === "date" ? (
                <DateField name={name} defaultValue={f.value} aria-label={f.name} />
              ) : (
                <input className="input" name={name} defaultValue={f.value} inputMode={f.fieldType === "number" ? "decimal" : undefined} maxLength={500} />
              )}
            </label>
          );
        })}
      </div>
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>
        {pending ? "שומרים..." : "שמירת השדות"}
      </button>
    </form>
  );
}
