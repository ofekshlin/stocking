// Deterministic receipt parsing (SHL-112/SHL-113): turns text extracted from a
// digital receipt (PDF text layer, HTML page or pasted text) into line items.
// No AI is involved; image-only receipts need an AI provider (see receipt-providers.ts).

import type { UnitHint } from "./receipt-units";

export type { UnitHint };

export interface ParsedReceiptItem {
  name: string;
  quantity: number;
  price: number | null;
  barcode: string | null;
  /** "kg" when the line was sold by weight (e.g. 1.234 ק"ג), otherwise "unit" (SHL-146). */
  unitHint?: UnitHint;
}

export interface ParsedReceipt {
  storeName: string | null;
  purchasedOn: string | null; // YYYY-MM-DD
  total: number | null;
  items: ParsedReceiptItem[];
}

const Q = '"';
const SKIP_WORDS = [
  "סה" + Q + "כ", "סה״כ", "סהכ", "סך הכל", "סך הכול", "לתשלום", "שולם", "מזומן", "אשראי", "ויזה", "מסטרקרד", "כרטיס",
  "עודף", "מעמ", "מע" + Q + "מ", "מע״מ", "חשבונית", "קבלה", "קופה", "קופאי", "קופאית", "טלפון", "טל'", "ח.פ", "ע.מ", "עוסק",
  "תאריך", "שעה", "פריטים", "הנחה", "מבצע", "חיסכון", "חסכת", "נקודות", "מועדון", "יתרה", "תודה", "להתראות", "ברוכים",
  "אישור", "שובר", "זיכוי", "פירוט", "כמות", "מחיר", "תיאור", "ברקוד", "עסקה", "תשלומים", "דיגיטל",
  "כתובת", "סניף", "לקוח", "צבירה", "מימוש", "subtotal", "total", "vat", "cash", "change",
];

const STORES: [RegExp, string][] = [
  [/שופרסל|shufersal/i, "שופרסל"],
  [/רמי לוי|rami levy/i, "רמי לוי"],
  [/יוחננוף/i, "יוחננוף"],
  [/אושר עד/i, "אושר עד"],
  [/ויקטורי/i, "ויקטורי"],
  [/יינות ביתן|carrefour|קרפור/i, "קרפור"],
  [/טיב טעם/i, "טיב טעם"],
  [/מחסני השוק/i, "מחסני השוק"],
  [/חצי חינם/i, "חצי חינם"],
  [/סופר יודה/i, "סופר יודה"],
  [/קינג סטור/i, "קינג סטור"],
  [/פרש מרקט|fresh market/i, "פרש מרקט"],
  [/סופר פארם|super-?pharm/i, "סופר-פארם"],
  [/am:pm/i, "AM:PM"],
  [/דבאח/i, "דבאח"],
  [/נתיב החסד/i, "נתיב החסד"],
];

const HOUSEHOLD_WORDS = [
  "נייר טואלט", "מגבות נייר", "סבון", "שמפו", "מרכך", "משחת שיניים", "מברשת", "דאודורנט", "אבקת כביסה", "כביסה",
  "אקונומיקה", "מנקה", "ניקוי", "ספוג", "שקיות", "אשפה", "ניילון", "אלומיניום", "רדיד", "נרות", "סוללות", "סוללה", "חיתול",
  "מגבונים", "חד פעמי", "חד" + Q + "פ", "מרסס", "קוטל", "מטהר", "אסלה", "רצפות",
];

export function isHouseholdItemName(name: string): boolean {
  return HOUSEHOLD_WORDS.some((w) => name.includes(w));
}

const NUM = String.raw`-?\d{1,3}(?:,\d{3})*(?:\.\d+)?|-?\d+(?:\.\d+)?`;

function toNum(s: string): number {
  return Number(s.replace(/,/g, ""));
}

function normalizeQuotes(s: string): string {
  return s.replace(/[\u05F4\u201C\u201D]/g, '"').replace(/[\u05F3\u2018\u2019]/g, "'");
}

/** Strips HTML to readable text, keeping table rows and block elements on separate lines. */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:tr|p|div|li|h[1-6]|table|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, "\t").replace(/\t+/g, "\t").trim())
    .filter(Boolean)
    .join("\n");
}

function detectDate(text: string): string | null {
  const m = /\b(\d{1,2})[./](\d{1,2})[./](\d{2,4})\b/.exec(text);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 2000 || y > 2100) return null;
  return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}

function detectStore(text: string): string | null {
  const head = text.slice(0, 1500);
  for (const [re, name] of STORES) if (re.test(head)) return name;
  return null;
}

function shouldSkip(line: string): boolean {
  const l = normalizeQuotes(line).toLowerCase();
  if (!/[\u0590-\u05FFa-z]/i.test(l)) return true;
  return SKIP_WORDS.some((w) => l.includes(w.toLowerCase()));
}

function cleanName(name: string): string {
  return name
    .replace(/[*#=|]+/g, " ")
    .replace(/\s*(?:₪|ש"ח|ש״ח)\s*/g, " ")
    .replace(/^[\s\-–:.,]+|[\s\-–:.,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parses one receipt line. Returns null if it does not look like a purchased item. */
export function parseReceiptLine(rawLine: string): ParsedReceiptItem | null {
  let line = normalizeQuotes(rawLine).replace(/\u00a0/g, " ").trim();
  if (!line || shouldSkip(line)) return null;

  let barcode: string | null = null;
  const bc = /(?:^|\s)(\d{8,14})(?=\s|$)/.exec(line);
  if (bc) {
    barcode = bc[1];
    line = line.replace(bc[0], " ");
  }

  let quantity: number | null = null;
  let unitHint: UnitHint = "unit";
  const weight = /(\d+(?:\.\d+)?)\s*(?:ק"ג|ק״ג|קג|קילו|kg)(?=\s|$|\d)/i.exec(line);
  if (weight) {
    quantity = Number(weight[1]);
    unitHint = "kg";
    line = line.replace(weight[0], " ");
    // Drop the "per kg" unit price: "12.90 לק"ג".
    line = line.replace(/\d+(?:\.\d+)?\s*(?:ל|\/)\s*(?:ק"ג|ק״ג|קג)/g, " ");
  } else {
    const mult = /(?:^|\s)(\d+(?:\.\d+)?)\s*[xX×]\s*(?=\d)/.exec(line);
    if (mult) {
      quantity = Number(mult[1]);
      line = line.replace(mult[0], " ");
    }
  }
  line = line.replace(/\s[xX×]\s*\d+(?:\.\d+)?/g, " ");

  const numbers = [...line.matchAll(new RegExp("(?:^|\\s|\\t)(" + NUM + ")(?=\\s|\\t|$|₪)", "g"))];
  let price: number | null = null;
  if (numbers.length) {
    price = toNum(numbers[numbers.length - 1][1]);
    let cut = line.length;
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      const after = line.slice((n.index ?? 0) + n[0].length).replace(/₪|ש"ח|ש״ח/g, "").trim();
      if (/^(?:-?\d[\d,.]*\s*)*$/.test(after)) cut = n.index ?? cut;
      else break;
    }
    line = line.slice(0, cut);
    if (quantity === null && numbers.length >= 2) {
      const lead = /^\s*(\d{1,2})\s+(?=\D)/.exec(line);
      if (lead) {
        quantity = Number(lead[1]);
        line = line.slice(lead[0].length);
      }
    }
  } else if (!barcode || line.length > 60) {
    return null;
  }

  // Unit price left at the start after "2 X 5.90 name".
  if (quantity !== null) line = line.replace(/^\s*\d+(?:\.\d+)?\s+(?=\D)/, " ");
  const name = cleanName(line.replace(/\t/g, " "));
  if (!name || !/[\u0590-\u05FFa-z]/i.test(name) || name.length < 2) return null;
  if (price !== null && price < 0) return null; // discounts / refunds
  return { name, quantity: quantity && quantity > 0 ? quantity : 1, price, barcode, unitHint };
}

export function parseReceiptText(text: string): ParsedReceipt {
  const lines = text.split(/\r?\n/);
  const items: ParsedReceiptItem[] = [];
  let total: number | null = null;
  for (const raw of lines) {
    const l = normalizeQuotes(raw);
    if (total === null && /(?:סה"כ|סהכ|סך הכל|לתשלום|total)/i.test(l) && !/ביניים/.test(l)) {
      const nums = [...l.matchAll(/\d+(?:\.\d+)?/g)];
      if (nums.length) total = Number(nums[nums.length - 1][0]);
    }
    const item = parseReceiptLine(raw);
    if (item) items.push(item);
  }
  return { storeName: detectStore(text), purchasedOn: detectDate(text), total, items };
}
