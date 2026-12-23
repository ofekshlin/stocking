// Executing Hebrew commands (SHL-115) against household data. Updates are previewed
// first and only applied after the user confirms.
import { listProducts } from "./catalog";
import { parseCommand, productCandidates, resolveDatePhrase, type CommandIntent } from "./commands";
import { addDays, dayKey, parseDateInput } from "./dates";
import { formatQty } from "./format";
import { addItem, listLists } from "./shopping";
import { consumeStock, getInventory, listBatches, purchaseStock, updateBatch } from "./stock";

export interface CommandProduct {
  id: string;
  name: string;
}

export interface CommandPreview {
  intent: CommandIntent["type"];
  text: string;
  /** Human readable description of what will happen. */
  summary: string;
  product: CommandProduct | null;
  candidates: CommandProduct[];
  quantity: number | null;
  all: boolean;
  date: string | null;
  /** Queries are answered immediately; updates need confirmation. */
  isUpdate: boolean;
  canApply: boolean;
}

type CatalogRow = { id: string; name: string };

export function findProductForPhrase(phrase: string, catalog: CatalogRow[]): { product: CatalogRow | null; candidates: CatalogRow[] } {
  const cands = productCandidates(phrase);
  for (const c of cands) {
    const exact = catalog.find((p) => p.name === c);
    if (exact) return { product: exact, candidates: [exact] };
  }
  for (const c of cands) {
    const starts = catalog.filter((p) => p.name.startsWith(c + " ") || p.name.startsWith(c));
    if (starts.length === 1) return { product: starts[0], candidates: starts };
    if (starts.length > 1) return { product: starts.sort((a, b) => a.name.length - b.name.length)[0], candidates: starts.slice(0, 5) };
  }
  for (const c of cands) {
    const contains = catalog.filter((p) => p.name.includes(c) || c.includes(p.name));
    if (contains.length) return { product: contains.sort((a, b) => a.name.length - b.name.length)[0], candidates: contains.slice(0, 5) };
  }
  return { product: null, candidates: [] };
}

export async function previewCommand(householdId: string, text: string, productId?: string | null): Promise<CommandPreview> {
  const intent = parseCommand(text);
  const base: CommandPreview = { intent: intent.type, text, summary: "", product: null, candidates: [], quantity: null, all: false, date: null, isUpdate: false, canApply: false };
  if (intent.type === "unknown") {
    return { ...base, summary: "לא הבנתי את הפקודה. נסו למשל: ״השתמשתי ב־2 ביצים״, ״קניתי חלב״, ״תוסיף עגבניות לרשימה״, ״כמה חלב יש?״" };
  }
  const catalog = (await listProducts(householdId)).map((p) => ({ id: p.product.id, name: p.product.name }));
  const found = productId ? { product: catalog.find((p) => p.id === productId) ?? null, candidates: [] } : findProductForPhrase(intent.product, catalog);
  const product = found.product;
  const inventory = await getInventory(householdId);
  const inv = product ? inventory.find((i) => i.id === product.id) : undefined;
  const today = dayKey(new Date());

  if (intent.type === "shopping_add") {
    const name = product?.name ?? productCandidates(intent.product).at(-1) ?? intent.product;
    return {
      ...base,
      product,
      candidates: found.candidates,
      quantity: intent.quantity,
      isUpdate: true,
      canApply: Boolean(name),
      summary: "הוספה לרשימת הקניות: " + name + (intent.quantity ? " × " + intent.quantity : ""),
    };
  }

  if (!product) {
    return { ...base, summary: "לא מצאתי בקטלוג מוצר בשם ״" + intent.product + "״. אפשר ליצור אותו קודם בקטלוג." };
  }
  const qtyText = inv ? formatQty(inv.quantity, inv.unitName, inv.unitPlural) : "";

  if (intent.type === "query") {
    const expiry = inv?.nextExpiry ? " · תוקף קרוב: " + dayKey(inv.nextExpiry) + (inv.daysLeft !== null ? " (" + (inv.daysLeft < 0 ? "פג" : "בעוד " + inv.daysLeft + " ימים") + ")" : "") : "";
    const where = inv?.locationNames.length ? " · " + inv.locationNames.join(", ") : "";
    return { ...base, product, summary: product.name + ": " + (inv && inv.quantity > 0 ? "יש " + qtyText : "אין במלאי") + where + expiry };
  }

  if (intent.type === "consume") {
    if (!inv || inv.quantity <= 0) return { ...base, product, summary: product.name + " כבר לא במלאי." };
    return {
      ...base,
      product,
      candidates: found.candidates,
      quantity: intent.all ? inv.quantity : intent.quantity,
      all: intent.all,
      isUpdate: true,
      canApply: true,
      summary: (intent.all ? "סימון שנגמר: " : "צריכה של " + intent.quantity + " ") + product.name + " (יש עכשיו " + qtyText + ")",
    };
  }

  if (intent.type === "purchase") {
    let date: string | null = null;
    if (intent.expiryText) {
      date = resolveDatePhrase(intent.expiryText, today);
      if (!date) return { ...base, product, summary: "לא הבנתי את התאריך ״" + intent.expiryText + "״." };
    }
    return {
      ...base,
      product,
      candidates: found.candidates,
      quantity: intent.quantity,
      date,
      isUpdate: true,
      canApply: true,
      summary: "קנייה של " + intent.quantity + " " + product.name + (date ? " · תוקף עד " + date : ""),
    };
  }

  // expiry
  const date = resolveDatePhrase(intent.expiryText, today);
  if (!date) return { ...base, product, summary: "לא הבנתי את התאריך ״" + intent.expiryText + "״." };
  const batches = await listBatches(householdId, product.id);
  if (!batches.length) return { ...base, product, summary: "אין אצוות במלאי של " + product.name + "." };
  return { ...base, product, candidates: found.candidates, date, isUpdate: true, canApply: true, summary: "עדכון התוקף של " + product.name + " ל־" + date + " (" + batches.length + " אצוות)" };
}

export async function applyCommand(householdId: string, userId: string | null, preview: CommandPreview): Promise<string> {
  if (!preview.canApply) throw new Error("הפקודה לא ניתנת לביצוע");
  const intent = parseCommand(preview.text);
  if (intent.type === "shopping_add") {
    const lists = await listLists(householdId);
    const list = lists.find((l) => l.isDefault) ?? lists[0];
    const name = preview.product?.name ?? productCandidates(intent.product).at(-1) ?? intent.product;
    await addItem(householdId, list.id, { name, productId: preview.product?.id ?? null, quantity: preview.quantity });
    return "נוסף לרשימת הקניות: " + name;
  }
  if (!preview.product) throw new Error("המוצר לא נמצא");
  if (intent.type === "consume") {
    await consumeStock(householdId, { productId: preview.product.id, quantity: preview.quantity ?? 1, all: preview.all, userId, note: "פקודה: " + preview.text });
    return preview.all ? preview.product.name + " סומן כנגמר" : "נרשמה צריכה של " + (preview.quantity ?? 1) + " " + preview.product.name;
  }
  if (intent.type === "purchase") {
    let bestBefore: Date | null | undefined = preview.date ? parseDateInput(preview.date) : undefined;
    if (bestBefore === undefined) {
      const [p] = (await listProducts(householdId)).filter((r) => r.product.id === preview.product!.id);
      bestBefore = p?.product.defaultShelfLifeDays ? addDays(new Date(), p.product.defaultShelfLifeDays) : undefined;
    }
    await purchaseStock(householdId, { productId: preview.product.id, quantity: preview.quantity ?? 1, bestBefore, userId, note: "פקודה: " + preview.text });
    return "נוסף למלאי: " + (preview.quantity ?? 1) + " " + preview.product.name;
  }
  if (intent.type === "expiry") {
    const batches = await listBatches(householdId, preview.product.id);
    const date = preview.date ? parseDateInput(preview.date) : null;
    for (const b of batches) await updateBatch(householdId, b.id, { bestBefore: date, userId });
    return "התוקף של " + preview.product.name + " עודכן ל־" + preview.date;
  }
  throw new Error("הפקודה לא ניתנת לביצוע");
}
