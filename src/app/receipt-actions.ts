"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLiveViewer } from "@/lib/viewer";
import { fetchReceiptLink, ReceiptLinkError } from "@/lib/receipt-link";
import { extractReceipt } from "@/lib/receipt-providers";
import { parseReceiptText } from "@/lib/receipt-parser";
import {
  ReceiptError,
  addReceiptItem,
  confirmReceipt,
  createReceiptDraft,
  deleteReceiptItem,
  discardReceipt,
  updateReceiptHeader,
  updateReceiptItem,
} from "@/lib/receipts";

export interface ReceiptActionResult {
  ok: boolean;
  message: string;
  receiptId?: string;
  needsAiProvider?: boolean;
}

const MAX_UPLOAD = 8 * 1024 * 1024;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function fail(err: unknown): ReceiptActionResult {
  if (err instanceof ReceiptError || err instanceof ReceiptLinkError) return { ok: false, message: err.message };
  console.error("[stocking] receipt action failed", err);
  return { ok: false, message: "משהו השתבש, נסו שוב" };
}

export async function uploadReceiptAction(_prev: ReceiptActionResult | null, fd: FormData): Promise<ReceiptActionResult> {
  const v = await requireLiveViewer();
  try {
    const file = fd.get("file");
    const text = str(fd, "text");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD) return { ok: false, message: "הקובץ גדול מדי (עד 8MB)" };
      const name = file.name || "receipt";
      const type = file.type.toLowerCase();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isPdf = type === "application/pdf" || /\.pdf$/i.test(name);
      const isImage = type.startsWith("image/") || /\.(jpe?g|png|webp|heic)$/i.test(name);
      const isText = type.startsWith("text/") || /\.(txt|html?)$/i.test(name);
      if (!isPdf && !isImage && !isText) return { ok: false, message: "אפשר להעלות JPG, PNG, PDF או קובץ טקסט" };
      const decoded = isText ? new TextDecoder("utf-8").decode(bytes) : undefined;
      const result = await extractReceipt(
        isPdf ? { kind: "pdf", bytes } : isImage ? { kind: "image", bytes, mimeType: type } : { kind: /\.html?$/i.test(name) || type.includes("html") ? "html" : "text", text: decoded },
      );
      const receipt = await createReceiptDraft(v.household.id, v.userId, {
        source: "upload",
        fileName: name,
        extraction: result.method,
        parsed: result.parsed,
        rawText: decoded ?? null,
      });
      revalidatePath("/receipts");
      return {
        ok: true,
        receiptId: receipt.id,
        needsAiProvider: result.needsAiProvider,
        message: result.note ?? "נמצאו " + result.parsed.items.length + " פריטים. בדקו ואשרו לפני הוספה למלאי.",
      };
    }
    if (text) {
      const parsed = parseReceiptText(text);
      const receipt = await createReceiptDraft(v.household.id, v.userId, { source: "text", extraction: "plain-text", parsed, rawText: text });
      revalidatePath("/receipts");
      return { ok: true, receiptId: receipt.id, message: "נמצאו " + parsed.items.length + " פריטים. בדקו ואשרו לפני הוספה למלאי." };
    }
    return { ok: false, message: "בחרו קובץ או הדביקו את טקסט הקבלה" };
  } catch (err) {
    return fail(err);
  }
}

export async function linkReceiptAction(_prev: ReceiptActionResult | null, fd: FormData): Promise<ReceiptActionResult> {
  const v = await requireLiveViewer();
  try {
    const url = str(fd, "url");
    if (!url) return { ok: false, message: "הדביקו קישור לקבלה" };
    const fetched = await fetchReceiptLink(url);
    const result = await extractReceipt(fetched);
    const receipt = await createReceiptDraft(v.household.id, v.userId, {
      source: "link",
      sourceUrl: fetched.finalUrl,
      extraction: result.method,
      parsed: result.parsed,
      rawText: fetched.text ?? null,
    });
    revalidatePath("/receipts");
    const blocked = !result.parsed.items.length && !result.needsAiProvider;
    return {
      ok: true,
      receiptId: receipt.id,
      needsAiProvider: result.needsAiProvider,
      message:
        result.note ??
        (blocked
          ? "הקישור נפתח, אבל לא זוהו בו פריטים. אפשר להדביק את טקסט הקבלה במסך האישור."
          : "נמצאו " + result.parsed.items.length + " פריטים. בדקו ואשרו לפני הוספה למלאי."),
    };
  } catch (err) {
    return fail(err);
  }
}

async function run(fn: (householdId: string) => Promise<string>): Promise<ReceiptActionResult> {
  const v = await requireLiveViewer();
  try {
    const message = await fn(v.household.id);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    return fail(err);
  }
}

const nullable = (fd: FormData, k: string) => (fd.has(k) ? str(fd, k) || null : undefined);
const numberOr = (fd: FormData, k: string) => {
  if (!fd.has(k)) return undefined;
  const n = Number(str(fd, k).replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

export async function updateReceiptItemAction(fd: FormData) {
  return run(async (h) => {
    await updateReceiptItem(h, str(fd, "itemId"), {
      rawName: fd.has("rawName") ? str(fd, "rawName") : undefined,
      quantity: numberOr(fd, "quantity"),
      price: fd.has("price") ? (str(fd, "price") ? numberOr(fd, "price") ?? null : null) : undefined,
      productId: fd.has("productId") ? str(fd, "productId") || null : undefined,
      kind: fd.has("kind") ? (str(fd, "kind") === "household" ? "household" : "food") : undefined,
      included: fd.has("included") ? str(fd, "included") === "1" : undefined,
      bestBefore: nullable(fd, "bestBefore"),
      locationId: nullable(fd, "locationId"),
      unitId: nullable(fd, "unitId"),
    });
    return "עודכן";
  });
}

export async function addReceiptItemAction(fd: FormData) {
  return run(async (h) => {
    await addReceiptItem(h, str(fd, "receiptId"), str(fd, "name"), numberOr(fd, "quantity") ?? 1);
    return "הפריט נוסף";
  });
}

export async function deleteReceiptItemAction(fd: FormData) {
  return run(async (h) => {
    await deleteReceiptItem(h, str(fd, "itemId"));
    return "הפריט הוסר";
  });
}

export async function updateReceiptHeaderAction(fd: FormData) {
  return run(async (h) => {
    await updateReceiptHeader(h, str(fd, "receiptId"), { storeName: str(fd, "storeName") || null, purchasedOn: str(fd, "purchasedOn") || null });
    return "פרטי הקבלה עודכנו";
  });
}

/** Adds items parsed from pasted receipt text into an existing draft (e.g. after an image that could not be read). */
export async function appendReceiptTextAction(fd: FormData) {
  return run(async (h) => {
    const parsed = parseReceiptText(str(fd, "text"));
    const lines = parsed.items.length ? parsed.items : [];
    for (const i of lines) await addReceiptItem(h, str(fd, "receiptId"), i.name, i.quantity, i.unitHint ?? "unit");
    return lines.length ? "נוספו " + lines.length + " פריטים מהטקסט" : "לא זוהו פריטים בטקסט";
  });
}

export async function discardReceiptAction(fd: FormData) {
  const v = await requireLiveViewer();
  await discardReceipt(v.household.id, str(fd, "receiptId"));
  revalidatePath("/receipts");
  redirect("/receipts");
}

export async function confirmReceiptAction(_prev: ReceiptActionResult | null, fd: FormData): Promise<ReceiptActionResult> {
  const v = await requireLiveViewer();
  try {
    const r = await confirmReceipt(v.household.id, str(fd, "receiptId"), v.userId, {
      createMissing: fd.has("createMissing"),
      removeFromShopping: fd.has("removeFromShopping"),
    });
    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        r.added + " פריטים נוספו למלאי" + (r.created ? " (" + r.created + " מוצרים חדשים)" : "") +
        (r.removedFromShopping ? " · " + r.removedFromShopping + " הוסרו מרשימת הקניות" : "") +
        (r.skipped ? " · " + r.skipped + " לא נכנסו למלאי" : ""),
    };
  } catch (err) {
    return fail(err);
  }
}
