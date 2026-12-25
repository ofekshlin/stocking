// Hebrew text / voice commands (SHL-115): deterministic parsing of short commands such as
// "השתמשתי ב־2 ביצים", "קניתי חלב עד יום שלישי", "תוסיף עגבניות לרשימה", "כמה חלב יש?".

export type CommandIntent =
  | { type: "consume"; product: string; quantity: number; all: boolean }
  | { type: "purchase"; product: string; quantity: number; expiryText: string | null }
  | { type: "shopping_add"; product: string; quantity: number | null }
  | { type: "expiry"; product: string; expiryText: string }
  | { type: "query"; product: string }
  | { type: "unknown"; text: string };

const NUM_WORDS: Record<string, number> = {
  אחד: 1, אחת: 1, שניים: 2, שתיים: 2, שני: 2, שתי: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5,
  שש: 6, שישה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10, חצי: 0.5,
};

const UNIT_WORDS = new Set(["יחידות", "יחידה", "יח'", "קופסאות", "קופסה", "קופסא", "חבילות", "חבילה", "בקבוקים", "בקבוק", "שקית", "שקיות", "ק\"ג", "קילו", "גרם", "ליטר"]);

function normalize(text: string): string {
  return text
    .replace(/[\u05BE\u2013\u2014]/g, " ")
    .replace(/[?!.,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits "quantity + product" like "2 ביצים", "שתי ביצים", "ביצים". */
export function splitQuantity(phrase: string): { quantity: number | null; product: string } {
  const words = phrase.split(" ").filter(Boolean);
  if (words.length > 1 && words[0] === "ב") words.shift(); // "ב 2 ביצים" after the maqaf
  let quantity: number | null = null;
  if (words.length > 1) {
    const first = words[0].replace(/^ב/, "");
    if (/^\d+(?:[.,]\d+)?$/.test(words[0])) {
      quantity = Number(words[0].replace(",", "."));
      words.shift();
    } else if (NUM_WORDS[words[0]] !== undefined) {
      quantity = NUM_WORDS[words[0]];
      words.shift();
    } else if (NUM_WORDS[first] !== undefined && words[0].startsWith("ב")) {
      quantity = NUM_WORDS[first];
      words.shift();
    }
    if (quantity !== null && words.length > 1 && UNIT_WORDS.has(words[0])) words.shift();
  }
  // trailing "x2"
  const last = words[words.length - 1] ?? "";
  const xm = /^[x×](\d+(?:\.\d+)?)$/i.exec(last);
  if (xm && words.length > 1) {
    quantity = Number(xm[1]);
    words.pop();
  }
  return { quantity, product: words.join(" ").replace(/^(?:את ה|את |ה)/, (m) => (m === "ה" && words.join(" ").length > 3 ? "" : m)).trim() };
}

function cleanProduct(p: string): string {
  return p
    .replace(/^(?:את|של)\s+/, "")
    .replace(/^ב(?=\d)/, "")
    .trim();
}

/**
 * Candidate spellings of a product phrase without Hebrew prefixes (ה, ב, מה, בה),
 * most specific first. The caller picks the first candidate that matches a product.
 */
export function productCandidates(p: string): string[] {
  const base = p.trim();
  const out = [base];
  const push = (s: string) => {
    if (s.length >= 2 && !out.includes(s)) out.push(s);
  };
  for (const pre of ["בה", "מה", "לה", "שה"]) if (base.startsWith(pre)) push(base.slice(1));
  for (const pre of ["ה", "ב", "מ", "ל"]) if (base.startsWith(pre)) push(base.slice(1));
  if (base.startsWith("ה")) push(base.slice(1));
  return out;
}

export function parseCommand(input: string): CommandIntent {
  const text = normalize(input);
  if (!text) return { type: "unknown", text: input };
  let m: RegExpExecArray | null;

  // Query: "כמה חלב יש?", "יש חלב?", "מה המצב של החלב", "מתי פג החלב"
  m = /^כמה\s+(.+?)\s+(?:יש|נשאר|נשארו)(?:\s.*)?$/.exec(text) ?? /^יש\s+(?:לנו\s+)?(.+)$/.exec(text) ?? /^(?:מה המצב של|מתי פג תוקף|מתי פג|מה התוקף של)\s+(.+)$/.exec(text);
  if (m) return { type: "query", product: cleanProduct(m[1]) };

  // Expiry update: "עדכן תוקף של חלב ליום שלישי", "התוקף של החלב הוא 30/12"
  m = /^(?:עדכן|עדכני|שנה|תעדכן)\s+(?:את\s+)?(?:ה)?תוקף\s+(?:של\s+)?(.+?)\s+(?:ל|עד)\s*-?\s*(.+)$/.exec(text) ?? /^(?:ה)?תוקף\s+של\s+(.+?)\s+(?:הוא\s+)?(?:עד\s+)?(.+)$/.exec(text);
  if (m) return { type: "expiry", product: cleanProduct(m[1]), expiryText: m[2].trim() };

  // Shopping list: "תוסיף עגבניות לרשימה", "הוסף 3 עגבניות לקניות", "צריך לקנות חלב", "חסר חלב"
  m = /^(?:תוסיף|תוסיפי|הוסף|הוסיפי|להוסיף|תרשום|תרשמי)\s+(.+?)\s+(?:לרשימה|לרשימת הקניות|לקניות|לרשימת קניות)$/.exec(text)
    ?? /^(?:תוסיף|תוסיפי|הוסף|הוסיפי|להוסיף)\s+(?:לרשימה|לרשימת הקניות|לקניות)\s+(.+)$/.exec(text)
    ?? /^(?:צריך לקנות|צריכים לקנות|חסר|חסרה|חסרים|נגמר וצריך)\s+(.+)$/.exec(text)
    ?? /^(.+?)\s+(?:לרשימה|לרשימת הקניות|לקניות)$/.exec(text);
  if (m) {
    const { quantity, product } = splitQuantity(cleanProduct(m[1]));
    return { type: "shopping_add", product, quantity };
  }

  // Consume: "השתמשתי ב־2 ביצים", "אכלנו חצי חבילה פסטה", "נגמר החלב", "זרקתי את היוגורט"
  m = /^(?:השתמשתי|השתמשנו|אכלתי|אכלנו|צרכתי|צרכנו|בישלתי עם|לקחתי|לקחנו|גמרתי|גמרנו|שתיתי|שתינו)\s+(?:את\s+)?(.+)$/.exec(text);
  if (m) {
    const { quantity, product } = splitQuantity(cleanProduct(m[1]));
    return { type: "consume", product, quantity: quantity ?? 1, all: false };
  }
  m = /^(?:נגמר|נגמרה|נגמרו|זרקתי|זרקנו)\s+(?:את\s+)?(.+)$/.exec(text);
  if (m) return { type: "consume", product: cleanProduct(m[1]), quantity: 0, all: true };

  // Purchase: "קניתי חלב עד יום שלישי", "קנינו 2 לחם", "הוסף למלאי 3 יוגורט"
  m = /^(?:קניתי|קנינו|הוספתי|הוספנו|הכנסתי|הבאתי|הבאנו)\s+(.+)$/.exec(text) ?? /^(?:תוסיף|הוסף)\s+למלאי\s+(.+)$/.exec(text);
  if (m) {
    let rest = m[1];
    let expiryText: string | null = null;
    const em = /^(.+?)\s+(?:ש)?(?:בתוקף עד|עד|עם תוקף עד|תוקף עד|תוקף)\s+(.+)$/.exec(rest);
    if (em) {
      rest = em[1];
      expiryText = em[2].trim();
    }
    const { quantity, product } = splitQuantity(cleanProduct(rest));
    return { type: "purchase", product, quantity: quantity ?? 1, expiryText };
  }

  return { type: "unknown", text };
}

const WEEKDAYS: Record<string, number> = { ראשון: 0, שני: 1, שלישי: 2, רביעי: 3, חמישי: 4, שישי: 5, שבת: 6 };

/**
 * Resolves Hebrew date phrases to YYYY-MM-DD: "מחר", "מחרתיים", "עוד 3 ימים", "עוד שבוע",
 * "יום שלישי", "בשבוע הבא", "30/12", "30.12.2026", "2026-12-30". Returns null if unknown.
 */
export function resolveDatePhrase(phrase: string, today: string): string | null {
  const p = phrase.replace(/^(?:יום|ליום|ביום)\s+/, "").trim();
  const base = new Date(today + "T12:00:00Z");
  const out = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (days: number) => out(new Date(base.getTime() + days * 86_400_000));
  if (/^היום$/.test(p)) return today;
  if (/^מחר$/.test(p)) return plus(1);
  if (/^מחרתיים$/.test(p)) return plus(2);
  let m = /^(?:עוד|בעוד)\s+(\d+)\s*(?:ימים|יום)$/.exec(p);
  if (m) return plus(Number(m[1]));
  if (/^(?:עוד|בעוד)\s+שבוע$/.test(p)) return plus(7);
  if (/^(?:עוד|בעוד)\s+שבועיים$/.test(p)) return plus(14);
  m = /^(?:עוד|בעוד)\s+(\d+)\s*שבועות$/.exec(p);
  if (m) return plus(7 * Number(m[1]));
  if (/^(?:עוד|בעוד)\s+חודש$/.test(p)) {
    const d = new Date(base);
    d.setUTCMonth(d.getUTCMonth() + 1);
    return out(d);
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p);
  if (m) return p;
  m = /^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/.exec(p);
  if (m) {
    let y = m[3] ? Number(m[3]) : base.getUTCFullYear();
    if (y < 100) y += 2000;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    let key = y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    if (!m[3] && key < today) key = y + 1 + key.slice(4);
    return key;
  }
  const weekdayName = p.replace(/\s+(?:הבא|הקרובה|הקרוב|הבאה)$/, "");
  if (WEEKDAYS[weekdayName] !== undefined) {
    const target = WEEKDAYS[weekdayName];
    let diff = (target - base.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return plus(diff);
  }
  return null;
}
