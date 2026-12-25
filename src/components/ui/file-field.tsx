"use client";

import { FileUp, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Styled Hebrew file picker replacing the browser's native "Choose File / No file chosen".
 * The real input stays in the form (visually hidden) so the selected file is submitted.
 */
export function FileField({
  name,
  accept,
  label,
  buttonText = "בחירת קובץ",
  emptyText = "לא נבחר קובץ",
  icon,
  required,
  id,
}: {
  name: string;
  accept?: string;
  label?: ReactNode;
  buttonText?: string;
  emptyText?: string;
  icon?: ReactNode;
  required?: boolean;
  id?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const inputId = id ?? "file-" + name;

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setFileName(null);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const clear = () => {
    if (ref.current) ref.current.value = "";
    setFileName(null);
  };

  return (
    <div className="field">
      {label ? <label htmlFor={inputId}>{label}</label> : null}
      <div className="file-field">
        <label htmlFor={inputId} className="btn btn-secondary btn-sm file-field-btn">
          {icon ?? <FileUp size={14} strokeWidth={1.85} aria-hidden />} {buttonText}
        </label>
        <input
          ref={ref}
          id={inputId}
          className="sr-only file-field-input"
          type="file"
          name={name}
          accept={accept}
          required={required}
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
        />
        <span className={"file-field-name fs12" + (fileName ? "" : " muted")} aria-live="polite" title={fileName ?? undefined}>
          {fileName ?? emptyText}
        </span>
        {fileName ? (
          <button type="button" className="icon-btn" aria-label="הסרת הקובץ" onClick={clear}>
            <X size={14} strokeWidth={1.85} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}
