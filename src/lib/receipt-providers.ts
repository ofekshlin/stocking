// Receipt extraction providers (SHL-112).
//
// Digital receipts (PDF with a text layer, HTML receipt pages, pasted text) are read
// deterministically. Photos and scanned PDFs need OCR / AI, which is done through a
// pluggable provider. No provider is configured by default and none is invented:
// without one, image receipts open an empty review screen for manual entry.
import { extractText, getDocumentProxy } from "unpdf";
import { htmlToText, parseReceiptText, type ParsedReceipt } from "./receipt-parser";
import { extractPairzonPdfRuns, isPairzonPdf } from "./pairzon-pdf";
import { parsePairzonRuns } from "./pairzon-receipt";

export interface ReceiptExtractionInput {
  kind: "pdf" | "image" | "html" | "text";
  bytes?: Uint8Array;
  text?: string;
  mimeType?: string;
}

export interface ReceiptAiProvider {
  id: string;
  /** Returns structured receipt data, or null when it cannot read the input. */
  extract(input: ReceiptExtractionInput): Promise<ParsedReceipt | null>;
}

/**
 * Registry of AI providers. A provider can be registered here once Ofek chooses a
 * free service; nothing is registered by default, so no keys or paid services are used.
 */
const providers: ReceiptAiProvider[] = [];

export function registerReceiptAiProvider(provider: ReceiptAiProvider) {
  providers.push(provider);
}

export function getReceiptAiProvider(): ReceiptAiProvider | null {
  return providers[0] ?? null;
}

export type ExtractionMethod = "pdf-text" | "html" | "plain-text" | "ai" | "manual";

export interface ExtractionResult {
  parsed: ParsedReceipt;
  method: ExtractionMethod;
  /** True when the file is an image / scanned PDF and no AI provider is available. */
  needsAiProvider: boolean;
  note: string | null;
}

const EMPTY: ParsedReceipt = { storeName: null, purchasedOn: null, total: null, items: [] };

export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}

export async function extractReceipt(input: ReceiptExtractionInput): Promise<ExtractionResult> {
  if (input.kind === "text") {
    return { parsed: parseReceiptText(input.text ?? ""), method: "plain-text", needsAiProvider: false, note: null };
  }
  if (input.kind === "html") {
    return { parsed: parseReceiptText(htmlToText(input.text ?? "")), method: "html", needsAiProvider: false, note: null };
  }
  if (input.kind === "pdf" && input.bytes && isPairzonPdf(input.bytes)) {
    try {
      const parsed = parsePairzonRuns(extractPairzonPdfRuns(input.bytes));
      if (parsed.items.length) return { parsed, method: "pdf-text", needsAiProvider: false, note: null };
    } catch {
      // Fall through to the generic PDF reader.
    }
  }
  if (input.kind === "pdf" && input.bytes) {
    let text = "";
    try {
      text = await extractPdfText(input.bytes);
    } catch {
      text = "";
    }
    const parsed = text.trim() ? parseReceiptText(text) : EMPTY;
    if (parsed.items.length) return { parsed, method: "pdf-text", needsAiProvider: false, note: null };
    return aiOrManual({ ...input, kind: "pdf" }, "לא נמצא טקסט קריא בקובץ ה־PDF (כנראה סריקה).");
  }
  return aiOrManual(input, "קריאת חשבונית מצילום דורשת ספק AI.");
}

async function aiOrManual(input: ReceiptExtractionInput, why: string): Promise<ExtractionResult> {
  const provider = getReceiptAiProvider();
  if (provider) {
    try {
      const parsed = await provider.extract(input);
      if (parsed) return { parsed, method: "ai", needsAiProvider: false, note: null };
    } catch {
      // fall through to manual review
    }
  }
  return {
    parsed: EMPTY,
    method: "manual",
    needsAiProvider: true,
    note: why + " עדיין לא הוגדר ספק AI, אז אפשר להוסיף את הפריטים ידנית במסך האישור או להדביק את טקסט הקבלה.",
  };
}
