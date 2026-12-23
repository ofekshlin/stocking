// Date helpers that treat calendar days in Israel time (Asia/Jerusalem),
// independent of the server time zone.

const TZ = "Asia/Jerusalem";

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD of the given instant in Israel time. */
export function dayKey(d: Date): string {
  return dayFmt.format(d);
}

function keyToUtcMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole calendar days from today (Israel) until the given date. Negative = past. */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.round((keyToUtcMs(dayKey(date)) - keyToUtcMs(dayKey(now))) / 86_400_000);
}

/** Adds whole days to a date (keeps the time of day). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Parses a YYYY-MM-DD form value as noon UTC, so the calendar day is stable across zones. */
export function parseDateInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toDateInput(date: Date | null | undefined): string {
  return date ? dayKey(date) : "";
}

/** "23.12" */
export function formatShortDate(date: Date | null | undefined): string {
  if (!date) return "";
  const [, m, d] = dayKey(date).split("-");
  return d + "." + m;
}

/** "23.12.2026" */
export function formatDate(date: Date | null | undefined): string {
  if (!date) return "";
  const [y, m, d] = dayKey(date).split("-");
  return d + "." + m + "." + y;
}

export function formatDateTime(date: Date): string {
  const time = new Intl.DateTimeFormat("he-IL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(date);
  return formatShortDate(date) + " · " + time;
}

/** Hebrew relative expiry label. */
export function expiryLabel(days: number, kind: "best_before" | "expires" = "best_before"): string {
  const verb = kind === "expires" ? "פג" : "עדיף לפני";
  if (days < 0) {
    const ago = -days;
    return (kind === "expires" ? "פג תוקף" : "עבר תאריך") + (ago === 1 ? " אתמול" : " לפני " + ago + " ימים");
  }
  if (days === 0) return verb + " היום";
  if (days === 1) return verb + " מחר";
  if (days === 2) return verb + " בעוד יומיים";
  if (days < 60) return verb + " בעוד " + days + " ימים";
  const months = Math.round(days / 30);
  return "תקין · " + months + " חוד׳";
}
