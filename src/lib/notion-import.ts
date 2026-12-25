// Import from Notion export files (SHL-138): "Groceries List", the "זוגי" shopping list
// and "Stayed at Home". Notion exports CSV (databases), Markdown (pages) or a ZIP of those.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { customListItems, customLists, equipment, products, shoppingItems } from "@/db/schema";
import { readZip } from "./zip";
import { addItem, createList, listLists } from "./shopping";
import { createCustomList, saveEquipment } from "./home-management";
import { createProduct } from "./catalog";
import { purchaseStock } from "./stock";

export type ImportTarget = "shopping" | "stock" | "equipment" | "custom_list";

export interface ImportRow {
  name: string;
  quantity: number | null;
  done: boolean;
  note: string | null;
  location: string | null;
  source: string;
}

export interface ParsedSource {
  fileName: string;
  rows: ImportRow[];
  suggestedTarget: ImportTarget;
  suggestedName: string;
}

export class ImportError extends Error {}

const NAME_KEYS = ["name", "title", "item", "product", "שם", "פריט", "מוצר", "כותרת"];
const QTY_KEYS = ["quantity", "qty", "amount", "כמות"];
const DONE_KEYS = ["done", "checked", "status", "bought", "בוצע", "נקנה", "סטטוס"];
const NOTE_KEYS = ["note", "notes", "description", "הערות", "הערה", "תיאור", "instructions", "הוראות"];
const LOC_KEYS = ["location", "room", "place", "מיקום", "חדר"];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === "\t" || ch === ";") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const truthy = (v: string) => /^(yes|true|done|checked|1|✓|✔|כן|בוצע|נקנה)$/i.test(v.trim());

function num(v: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)/.exec(v);
  return m ? Number(m[1].replace(",", ".")) : null;
}

function cleanName(s: string) {
  return s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function rowsFromCsv(text: string, source: string): ImportRow[] {
  const table = parseCsv(text);
  if (!table.length) return [];
  const header = table[0].map((h) => h.trim().toLowerCase());
  const find = (keys: string[]) => header.findIndex((h) => keys.includes(h));
  let nameIdx = find(NAME_KEYS);
  const hasHeader = nameIdx >= 0 || header.some((h) => [...QTY_KEYS, ...DONE_KEYS, ...NOTE_KEYS].includes(h));
  if (nameIdx < 0) nameIdx = 0;
  const qtyIdx = find(QTY_KEYS);
  const doneIdx = find(DONE_KEYS);
  const noteIdx = find(NOTE_KEYS);
  const locIdx = find(LOC_KEYS);
  const body = hasHeader ? table.slice(1) : table;
  return body
    .map((r) => ({
      name: cleanName(r[nameIdx] ?? ""),
      quantity: qtyIdx >= 0 ? num(r[qtyIdx] ?? "") : null,
      done: doneIdx >= 0 ? truthy(r[doneIdx] ?? "") : false,
      note: noteIdx >= 0 ? (r[noteIdx] ?? "").trim() || null : null,
      location: locIdx >= 0 ? (r[locIdx] ?? "").trim() || null : null,
      source,
    }))
    .filter((r) => r.name);
}

function rowsFromMarkdown(text: string, source: string): ImportRow[] {
  const out: ImportRow[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let tableHeader: string[] | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("|")) {
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (!tableHeader) {
        tableHeader = cells;
        continue;
      }
      const idx = tableHeader.findIndex((h) => NAME_KEYS.includes(h.toLowerCase()));
      const name = cleanName(cells[idx >= 0 ? idx : 0] ?? "");
      if (name) out.push({ name, quantity: null, done: false, note: null, location: null, source });
      continue;
    }
    const m = /^(?:[-*+]|\d+[.)])\s+(?:\[( |x|X)\]\s+)?(.+)$/.exec(line);
    if (!m) continue;
    let name = cleanName(m[2]);
    let quantity: number | null = null;
    const q = /^(?:(\d+(?:[.,]\d+)?)\s+)?(.+?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?$/.exec(name);
    if (q) {
      if (q[1]) quantity = Number(q[1].replace(",", "."));
      else if (q[3]) quantity = Number(q[3].replace(",", "."));
      name = q[2].trim();
    }
    if (name) out.push({ name, quantity, done: (m[1] ?? "").toLowerCase() === "x", note: null, location: null, source });
  }
  return out;
}

function rowsFromHtml(text: string, source: string): ImportRow[] {
  const items = [...text.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => cleanName(m[1].replace(/<[^>]+>/g, " ")));
  if (items.length) return items.filter(Boolean).map((name) => ({ name, quantity: null, done: false, note: null, location: null, source }));
  const rows = [...text.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => cleanName(c[1].replace(/<[^>]+>/g, " "))));
  if (rows.length < 2) return [];
  return rowsFromCsv(rows.map((r) => r.map((c) => '"' + c.replace(/"/g, '""') + '"').join(",")).join("\n"), source);
}

export function suggestTarget(fileName: string): ImportTarget {
  const f = fileName.toLowerCase();
  if (/stayed|equipment|ציוד/.test(f)) return "equipment";
  if (/grocer|מלאי|מזווה/.test(f)) return "stock";
  if (/קניות|shopping|זוגי/.test(f)) return "shopping";
  return "shopping";
}

function baseName(fileName: string) {
  return fileName
    .split("/")
    .pop()!
    .replace(/\.(csv|md|txt|html)$/i, "")
    .replace(/\s+[0-9a-f]{32}$/i, "")
    .replace(/_all$/i, "")
    .trim();
}

function parseFile(fileName: string, data: Buffer): ParsedSource | null {
  const text = data.toString("utf8");
  let rows: ImportRow[] = [];
  if (/\.csv$/i.test(fileName)) rows = rowsFromCsv(text, fileName);
  else if (/\.(md|txt)$/i.test(fileName)) rows = rowsFromMarkdown(text, fileName);
  else if (/\.html?$/i.test(fileName)) rows = rowsFromHtml(text, fileName);
  else return null;
  if (!rows.length) return null;
  return { fileName, rows, suggestedTarget: suggestTarget(fileName), suggestedName: baseName(fileName) };
}

/** Parses an uploaded Notion export (CSV, Markdown, HTML, or ZIP containing them). */
export function parseNotionExport(fileName: string, data: Buffer): ParsedSource[] {
  if (/\.zip$/i.test(fileName) || (data[0] === 0x50 && data[1] === 0x4b)) {
    let entries;
    try {
      entries = readZip(data);
    } catch {
      throw new ImportError("לא הצלחנו לקרוא את קובץ ה־ZIP");
    }
    // Notion sometimes nests a zip inside the export zip.
    const flat = entries.flatMap((e) => (/\.zip$/i.test(e.name) ? readZip(e.data) : [e]));
    const csvNames = new Set(flat.filter((e) => /\.csv$/i.test(e.name) && !/_all\.csv$/i.test(e.name)).map((e) => baseName(e.name)));
    const sources = flat
      .filter((e) => !(/_all\.csv$/i.test(e.name)) && !(/\.md$/i.test(e.name) && csvNames.has(baseName(e.name))))
      .map((e) => parseFile(e.name, e.data))
      .filter((s): s is ParsedSource => Boolean(s));
    if (!sources.length) throw new ImportError("לא נמצאו בקובץ רשימות לייבוא");
    return sources;
  }
  const one = parseFile(fileName || "export.csv", data) ?? (/\n|,/.test(data.toString("utf8")) ? parseFile("export.csv", data) : null);
  if (!one) throw new ImportError("לא נמצאו פריטים בקובץ");
  return [{ ...one, suggestedTarget: suggestTarget(fileName), suggestedName: baseName(fileName) || "ייבוא מ־Notion" }];
}

export interface ApplyResult {
  added: number;
  skipped: number;
  message: string;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Imports selected rows into the chosen target. Existing items with the same name are skipped. */
export async function applyImport(
  householdId: string,
  userId: string | null,
  target: ImportTarget,
  rows: ImportRow[],
  opts: { listId?: string | null; newListName?: string | null; includeDone?: boolean } = {},
): Promise<ApplyResult> {
  const db = getDb();
  const selected = rows.filter((r) => opts.includeDone || !r.done || target === "custom_list");
  let added = 0;
  let skipped = rows.length - selected.length;

  if (target === "shopping") {
    const lists = await listLists(householdId);
    let listId = opts.listId && lists.some((l) => l.id === opts.listId) ? opts.listId : null;
    if (!listId && opts.newListName?.trim()) listId = (await createList(householdId, opts.newListName.trim())).id;
    if (!listId) listId = (lists.find((l) => l.isDefault) ?? lists[0]).id;
    const before = (await db.select({ id: shoppingItems.id }).from(shoppingItems).where(eq(shoppingItems.listId, listId))).length;
    for (const r of selected) {
      try {
        await addItem(householdId, listId, { name: r.name, quantity: r.quantity, note: r.note });
        added++;
      } catch {
        skipped++;
      }
    }
    void before;
    return { added, skipped, message: "נוספו " + added + " פריטים לרשימת הקניות" };
  }

  if (target === "stock") {
    const existing = await db.select().from(products).where(eq(products.householdId, householdId));
    for (const r of selected) {
      let p = existing.find((x) => norm(x.name) === norm(r.name));
      if (!p) {
        p = await createProduct(householdId, { name: r.name });
        existing.push(p);
      }
      try {
        await purchaseStock(householdId, { productId: p.id, quantity: r.quantity ?? 1, note: "ייבוא מ־Notion", userId });
        added++;
      } catch {
        skipped++;
      }
    }
    return { added, skipped, message: "נוספו " + added + " מוצרים למלאי" };
  }

  if (target === "equipment") {
    const existing = await db.select({ name: equipment.name }).from(equipment).where(eq(equipment.householdId, householdId));
    const names = new Set(existing.map((e) => norm(e.name)));
    for (const r of selected) {
      if (names.has(norm(r.name))) {
        skipped++;
        continue;
      }
      await saveEquipment(householdId, { name: r.name, notes: r.note, instructions: null });
      names.add(norm(r.name));
      added++;
    }
    return { added, skipped, message: "נוספו " + added + " פריטי ציוד" };
  }

  // custom list
  const listName = (opts.newListName?.trim() || "ייבוא מ־Notion").slice(0, 60);
  let [list] = await db.select().from(customLists).where(and(eq(customLists.householdId, householdId), eq(customLists.name, listName))).limit(1);
  if (!list) {
    await createCustomList(householdId, listName, "יובא מ־Notion");
    [list] = await db.select().from(customLists).where(and(eq(customLists.householdId, householdId), eq(customLists.name, listName))).limit(1);
  }
  const existingItems = await db.select({ text: customListItems.text }).from(customListItems).where(eq(customListItems.listId, list.id));
  const texts = new Set(existingItems.map((i) => norm(i.text)));
  for (const r of selected) {
    if (texts.has(norm(r.name))) {
      skipped++;
      continue;
    }
    await db.insert(customListItems).values({ listId: list.id, text: r.name.slice(0, 200), done: r.done });
    texts.add(norm(r.name));
    added++;
  }
  return { added, skipped, message: "נוספו " + added + " פריטים לרשימה ״" + listName + "״" };
}
