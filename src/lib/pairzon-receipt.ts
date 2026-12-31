import type { ParsedReceipt, ParsedReceiptItem } from "./receipt-parser";
import type { PdfTextRun } from "./pairzon-pdf";

const PRICE_MAX_X = 90;
const QTY_MIN_X = 90;
const QTY_MAX_X = 140;
const NAME_MIN_X = 140;
const NAME_MAX_X = 230;
const CODE_MIN_X = 230;

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function money(text: string): number | null {
  const m = /^(\d+(?:\.\d+)?)$/.exec(clean(text));
  return m ? Number(m[1]) : null;
}

const HEADER_WORDS = new Set(["מחיר", "כמות", "תאור", "תיאור", "קוד פריט", "פריט"]);

interface Anchor {
  page: number;
  y: number;
  price: number;
}

export function parsePairzonRuns(runs: PdfTextRun[]): ParsedReceipt {
  const items: ParsedReceiptItem[] = [];
  const anchors: Anchor[] = [];
  for (const run of runs) {
    const value = money(run.text);
    if (value !== null && run.x < PRICE_MAX_X) anchors.push({ page: run.page, y: run.y, price: value });
  }

  const stopY = new Map<number, number>();
  for (const run of runs) {
    if (/^={5,}$/.test(clean(run.text))) stopY.set(run.page, run.y);
  }

  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    const stop = stopY.get(anchor.page);
    if (stop !== undefined && anchor.y <= stop + 2) continue;

    const next = anchors[i + 1];
    const lower = next && next.page === anchor.page ? (anchor.y + next.y) / 2 : anchor.y - 28;
    const prev = anchors[i - 1];
    const upper = prev && prev.page === anchor.page ? (prev.y + anchor.y) / 2 : anchor.y + 28;

    const inBand = (run: PdfTextRun) => run.page === anchor.page && run.y <= upper && run.y > lower;

    const qtyRun = runs
      .filter((run) => inBand(run) && run.x >= QTY_MIN_X && run.x < QTY_MAX_X && /\d/.test(run.text))
      .sort((a, b) => Math.abs(a.y - anchor.y) - Math.abs(b.y - anchor.y))[0];
    const quantity = qtyRun ? Number(clean(qtyRun.text).replace(",", ".")) : 1;
    // Weighed items print "ק"ג" under the weight in the quantity column (SHL-146).
    const weighed = runs.some((run) => inBand(run) && run.x >= QTY_MIN_X && run.x < QTY_MAX_X && /^(?:ק"ג|ק״ג|קג|kg)$/i.test(clean(run.text).replace(/[״]/g, '"')));

    const nameParts = runs
      .filter((run) => inBand(run) && run.x >= NAME_MIN_X && run.x < NAME_MAX_X)
      .filter((run) => clean(run.text) && !HEADER_WORDS.has(clean(run.text)) && !/^ק"ג$|^ק״ג$/.test(clean(run.text)))
      .filter((run, _idx, arr) => {
        const promoLine = arr.some((other) => Math.abs(other.y - run.y) < 2 && (clean(other.text) === "ב" || /מוגבל/.test(other.text)));
        return !promoLine;
      })
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((run) => clean(run.text));
    const name = nameParts.join(" ").replace(/\s+/g, " ").trim();

    const codeRun = runs.find((run) => inBand(run) && run.x >= CODE_MIN_X && /^\d{4,14}$/.test(clean(run.text)));
    const code = codeRun ? clean(codeRun.text) : null;
    const barcode = code && code.length >= 8 ? code : null;

    if (!name || !/[\u0590-\u05FFa-z]/i.test(name)) continue;
    items.push({
      name: name.slice(0, 120),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      price: anchor.price,
      barcode,
      unitHint: weighed ? "kg" : "unit",
    });
  }

  const allText = runs.map((r) => r.text).join("\n");
  const storeName = /אושר עד/.test(allText) ? "אושר עד" : /pairzon/i.test(allText) ? null : null;
  const date = /(\d{2})\/(\d{2})\/(\d{4})/.exec(allText);
  const purchasedOn = date ? date[3] + "-" + date[2] + "-" + date[1] : null;

  let total: number | null = null;
  const pay = runs.findIndex((r) => clean(r.text) === "לתשלום" || clean(r.text).includes("לתשלום"));
  if (pay >= 0) {
    const page = runs[pay].page;
    const y = runs[pay].y;
    const candidates = runs.filter((r) => r.page === page && Math.abs(r.y - y) < 8 && money(r.text) !== null);
    if (candidates.length) total = money(candidates.sort((a, b) => a.x - b.x)[0].text);
  }
  if (total === null) {
    const m = /(\d+\.\d{2})\s*:?\s*לתשלום|לתשלום\s*:?\s*(\d+\.\d{2})/.exec(allText);
    if (m) total = Number(m[1] ?? m[2]);
  }

  return { storeName: storeName ?? (allText.includes("אושר") ? "אושר עד" : null), purchasedOn, total, items };
}
