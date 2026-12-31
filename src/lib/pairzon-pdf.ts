// Pairzon receipt PDFs (WeasyPrint) embed a subset font whose ToUnicode map
// leaves most Hebrew glyphs empty, so pdf text extractors return garbage.
// The embedded cmap still maps glyph ids to Unicode. Decode glyph ids directly.

import { inflateSync } from "node:zlib";

export interface PdfTextRun {
  text: string;
  x: number;
  y: number;
  page: number;
}

interface PdfObject {
  dict: string;
  stream: Uint8Array | null;
}

function latin1(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("latin1");
}

function readObjects(pdf: Uint8Array): Map<number, PdfObject> {
  const src = latin1(pdf);
  const objects = new Map<number, PdfObject>();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const id = Number(m[1]);
    const start = m.index + m[0].length;
    const end = src.indexOf("endobj", start);
    if (end < 0) break;
    const body = src.slice(start, end);
    const streamAt = body.indexOf("stream");
    let dict = body;
    let stream: Uint8Array | null = null;
    if (streamAt >= 0) {
      dict = body.slice(0, streamAt);
      let dataStart = streamAt + "stream".length;
      if (body[dataStart] === "\r") dataStart++;
      if (body[dataStart] === "\n") dataStart++;
      const streamEnd = body.lastIndexOf("endstream");
      if (streamEnd > dataStart) {
        let raw = Buffer.from(body.slice(dataStart, streamEnd), "latin1");
        if (raw.length && raw[raw.length - 1] === 0x0a) raw = raw.subarray(0, raw.length - 1);
        if (raw.length && raw[raw.length - 1] === 0x0d) raw = raw.subarray(0, raw.length - 1);
        if (/\/FlateDecode/.test(dict)) {
          try {
            stream = inflateSync(raw);
          } catch {
            stream = null;
          }
        } else {
          stream = raw;
        }
      }
    }
    objects.set(id, { dict, stream });
  }
  return objects;
}

function u16(buf: Uint8Array, off: number): number {
  return (buf[off] << 8) | buf[off + 1];
}
function i16(buf: Uint8Array, off: number): number {
  const v = u16(buf, off);
  return v & 0x8000 ? v - 0x10000 : v;
}
function u32(buf: Uint8Array, off: number): number {
  return ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0;
}

/** glyph id -> unicode, from a TrueType cmap format 4. */
export function glyphUnicodeMap(font: Uint8Array): Map<number, string> {
  const map = new Map<number, string>();
  if (font.length < 12) return map;
  const numTables = u16(font, 4);
  let cmapOff = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(font[rec], font[rec + 1], font[rec + 2], font[rec + 3]);
    if (tag === "cmap") cmapOff = u32(font, rec + 8);
  }
  if (cmapOff < 0) return map;
  const n = u16(font, cmapOff + 2);
  let sub = -1;
  for (let i = 0; i < n; i++) {
    const rec = cmapOff + 4 + i * 8;
    const platform = u16(font, rec);
    const encoding = u16(font, rec + 2);
    const offset = u32(font, rec + 4);
    if ((platform === 3 && encoding === 1) || platform === 0) sub = cmapOff + offset;
  }
  if (sub < 0 || u16(font, sub) !== 4) return map;
  const segCount = u16(font, sub + 6) / 2;
  const endBase = sub + 14;
  const startBase = endBase + segCount * 2 + 2;
  const deltaBase = startBase + segCount * 2;
  const rangeBase = deltaBase + segCount * 2;
  for (let i = 0; i < segCount; i++) {
    const end = u16(font, endBase + i * 2);
    const start = u16(font, startBase + i * 2);
    const delta = i16(font, deltaBase + i * 2);
    const rangeOffset = u16(font, rangeBase + i * 2);
    if (start === 0xffff) continue;
    for (let cp = start; cp <= end; cp++) {
      let gid: number;
      if (rangeOffset === 0) {
        gid = (cp + delta) & 0xffff;
      } else {
        const addr = rangeBase + i * 2 + rangeOffset + (cp - start) * 2;
        const g = u16(font, addr);
        gid = g === 0 ? 0 : (g + delta) & 0xffff;
      }
      if (gid && !map.has(gid)) map.set(gid, String.fromCharCode(cp));
    }
  }
  return map;
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** PDF stores visual order. Reverse Hebrew runs into logical order. */
export function visualToLogical(text: string): string {
  return text.replace(/[\u0590-\u05FF]+(?:[\s"'׳״\-]+[\u0590-\u05FF]+)*/g, (run) => [...run].reverse().join(""));
}

function decodeGlyphs(hex: string, glyphs: Map<number, string>): string {
  let out = "";
  for (let i = 0; i + 3 < hex.length + 1; i += 4) {
    const gid = parseInt(hex.slice(i, i + 4), 16);
    if (!Number.isFinite(gid)) continue;
    out += glyphs.get(gid) ?? "";
  }
  return out;
}

function tokenize(content: string): string[] {
  const tokens: string[] = [];
  const re = /\((?:\\.|[^\\)])*\)|<(?:[0-9A-Fa-f\s]*)>|\[|\]|[^\s\[\]()<>]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) tokens.push(m[0]);
  return tokens;
}

function parseContent(content: string, glyphs: Map<number, string>, page: number): PdfTextRun[] {
  const tokens = tokenize(content);
  const runs: PdfTextRun[] = [];
  const stack: Matrix[] = [];
  let ctm: Matrix = IDENTITY;
  let tm: Matrix = IDENTITY;
  let tlm: Matrix = IDENTITY;
  let inText = false;
  const nums: number[] = [];

  const emit = (text: string) => {
    if (!text) return;
    const [x, y] = apply(multiply(tm, ctm), 0, 0);
    runs.push({ text: visualToLogical(text), x, y, page });
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(tok)) {
      nums.push(Number(tok));
      continue;
    }
    if (tok === "q") {
      stack.push(ctm);
      nums.length = 0;
      continue;
    }
    if (tok === "Q") {
      ctm = stack.pop() ?? IDENTITY;
      nums.length = 0;
      continue;
    }
    if (tok === "cm" && nums.length >= 6) {
      const m = nums.slice(-6) as Matrix;
      ctm = multiply(m, ctm);
      nums.length = 0;
      continue;
    }
    if (tok === "BT") {
      inText = true;
      tm = IDENTITY;
      tlm = IDENTITY;
      nums.length = 0;
      continue;
    }
    if (tok === "ET") {
      inText = false;
      nums.length = 0;
      continue;
    }
    if (tok === "Tm" && nums.length >= 6) {
      tm = nums.slice(-6) as Matrix;
      tlm = tm;
      nums.length = 0;
      continue;
    }
    if ((tok === "Td" || tok === "TD") && nums.length >= 2) {
      const tx = nums[nums.length - 2];
      const ty = nums[nums.length - 1];
      tlm = multiply([1, 0, 0, 1, tx, ty], tlm);
      tm = tlm;
      nums.length = 0;
      continue;
    }
    if (tok === "TJ" || tok === "Tj") {
      // operands are earlier tokens; handled below by scanning back is hard.
      nums.length = 0;
      continue;
    }
    if (tok.startsWith("<") && tok.endsWith(">")) {
      // hex string, emitted when followed by TJ/Tj. Look ahead within array.
      nums.length = 0;
      const hex = tok.slice(1, -1).replace(/\s+/g, "");
      emit(decodeGlyphs(hex, glyphs));
      continue;
    }
    nums.length = 0;
    void inText;
  }
  return runs;
}

function refs(dict: string, key: string): number[] {
  const m = new RegExp("/" + key + "\\s*(\\[[^\\]]*\\]|\\d+\\s+\\d+\\s+R)").exec(dict);
  if (!m) return [];
  return [...m[1].matchAll(/(\d+)\s+\d+\s+R/g)].map((x) => Number(x[1]));
}

export function extractPairzonPdfRuns(pdf: Uint8Array): PdfTextRun[] {
  const objects = readObjects(pdf);
  let font: Uint8Array | null = null;
  for (const obj of objects.values()) {
    if (obj.stream && /\/Length1\b/.test(obj.dict)) {
      font = obj.stream;
      break;
    }
  }
  if (!font) return [];
  const glyphs = glyphUnicodeMap(font);
  if (!glyphs.size) return [];

  const pages: PdfObject[] = [];
  for (const obj of objects.values()) {
    if (/\/Type\s*\/Page\b/.test(obj.dict) && !/\/Type\s*\/Pages\b/.test(obj.dict)) pages.push(obj);
  }
  const runs: PdfTextRun[] = [];
  pages.forEach((page, index) => {
    const contentIds = refs(page.dict, "Contents");
    for (const id of contentIds) {
      const content = objects.get(id)?.stream;
      if (!content) continue;
      runs.push(...parseContent(latin1(content), glyphs, index + 1));
    }
  });
  return runs;
}

export function isPairzonPdf(pdf: Uint8Array): boolean {
  const head = latin1(pdf.subarray(0, Math.min(pdf.length, 4000)));
  return /WeasyPrint/i.test(head) || /Pairzon/i.test(head);
}
