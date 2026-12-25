"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { formatIsraeliInput, parseFlexibleDate } from "@/lib/dates";

/**
 * Date input that always shows and accepts the Israeli dd/mm/yyyy form,
 * regardless of the browser locale (native <input type="date"> shows mm/dd/yyyy
 * in en-US browsers). The visible text field is typed by the user; a calendar
 * button opens the native picker. A hidden input submits the ISO YYYY-MM-DD
 * value under `name`, so server actions keep receiving the same format.
 */
export function DateField({
  name,
  defaultValue,
  value,
  onCommit,
  disabled,
  required,
  id,
  className = "input",
  style,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  placeholder = "יום/חודש/שנה",
}: {
  name?: string;
  /** ISO YYYY-MM-DD (uncontrolled). */
  defaultValue?: string | null;
  /** ISO YYYY-MM-DD (controlled). */
  value?: string | null;
  /** Called with the ISO value ("" when cleared) when the value changes and is valid. */
  onCommit?: (iso: string) => void;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  placeholder?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const initial = value ?? defaultValue ?? "";
  const [iso, setIso] = useState(initial);
  const [text, setText] = useState(formatIsraeliInput(initial));
  const [invalid, setInvalid] = useState(false);
  const textRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const lastProp = useRef(initial);

  // Controlled updates from outside.
  useEffect(() => {
    if (value === undefined || value === null) return;
    if (value !== lastProp.current) {
      lastProp.current = value;
      setIso(value);
      setText(formatIsraeliInput(value));
      setInvalid(false);
    }
  }, [value]);

  // Reset with the surrounding form (uncontrolled forms call reset after submit).
  useEffect(() => {
    const form = textRef.current?.form;
    if (!form || value !== undefined) return;
    const onReset = () => {
      const v = defaultValue ?? "";
      setIso(v);
      setText(formatIsraeliInput(v));
      setInvalid(false);
      textRef.current?.setCustomValidity("");
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue, value]);

  const applyText = (raw: string, commit: boolean) => {
    setText(raw);
    const parsed = parseFlexibleDate(raw);
    const bad = parsed === null;
    setInvalid(bad && raw.trim() !== "");
    textRef.current?.setCustomValidity(bad ? "תאריך לא תקין. יש להזין יום/חודש/שנה, למשל 23/12/2026" : "");
    if (!bad) {
      setIso(parsed);
      if (commit && parsed !== iso) onCommit?.(parsed);
      if (commit && raw.trim() && raw.trim() !== formatIsraeliInput(parsed)) setText(formatIsraeliInput(parsed));
    } else if (commit) {
      setIso("");
    }
  };

  const pick = (v: string) => {
    setIso(v);
    setText(formatIsraeliInput(v));
    setInvalid(false);
    textRef.current?.setCustomValidity("");
    onCommit?.(v);
  };

  return (
    <span className="date-field" style={style}>
      <input
        ref={textRef}
        id={inputId}
        className={className + " date-field-text" + (invalid ? " invalid" : "")}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        placeholder={placeholder}
        value={text}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-invalid={invalid || undefined}
        aria-describedby={inputId + "-hint"}
        onChange={(e) => applyText(e.target.value, false)}
        onBlur={(e) => applyText(e.target.value, true)}
      />
      <span id={inputId + "-hint"} className="sr-only">בפורמט יום/חודש/שנה, למשל 23/12/2026</span>
      <span className="date-field-picker">
        <CalendarDays size={16} strokeWidth={1.85} aria-hidden />
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-label={(ariaLabel ? ariaLabel + " – " : "") + "בחירה מלוח שנה"}
          value={iso}
          disabled={disabled}
          onChange={(e) => pick(e.target.value)}
          onClick={() => {
            try {
              pickerRef.current?.showPicker?.();
            } catch {
              // showPicker can throw when not triggered by a user gesture; the native click still opens it
            }
          }}
        />
      </span>
      {name ? <input type="hidden" name={name} value={invalid ? "invalid-date" : iso} /> : null}
    </span>
  );
}
