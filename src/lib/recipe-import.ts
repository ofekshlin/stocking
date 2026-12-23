// Recipe import (SHL-124): from a link (schema.org Recipe JSON-LD, used by most recipe
// sites and by pages shared from video apps), or from pasted recipe text.
// Import from photos / videos without structured data needs an AI provider, which is not configured.
import { assertPublicUrl, ReceiptLinkError } from "./receipt-link";
import { htmlToText } from "./receipt-parser";
import type { IngredientInput } from "./recipes";

export class RecipeImportError extends Error {}

export interface ImportedRecipe {
  title: string;
  description: string | null;
  instructions: string;
  servings: number | null;
  prepMinutes: number | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  ingredients: IngredientInput[];
  tags: string[];
}

const UNIT_ALIASES: Record<string, string> = {
  "כוס": "כוס", "כוסות": "כוס", "כף": "כף", "כפות": "כף", "כפית": "כפית", "כפיות": "כפית", "גרם": "גרם", "גר'": "גרם", "ק\"ג": "ק\"ג", "קילו": "ק\"ג",
  "מ\"ל": "מ\"ל", "מל": "מ\"ל", "ליטר": "ליטר", "יחידה": "יחידה", "יחידות": "יחידה", "יח'": "יחידה", "חבילה": "חבילה", "חבילות": "חבילה",
  "cup": "כוס", "cups": "כוס", "tbsp": "כף", "tsp": "כפית", "g": "גרם", "kg": "ק\"ג", "ml": "מ\"ל", "l": "ליטר",
};

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.333, "⅔": 0.667 };

/** Parses an ingredient line such as "2 כוסות קמח", "½ כפית מלח", "3 ביצים". */
export function parseIngredientLine(line: string): IngredientInput & { unitName: string | null } {
  let s = line.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "").trim();
  for (const [f, v] of Object.entries(FRACTIONS)) s = s.replace(f, " " + v + " ");
  s = s.replace(/\s+/g, " ").trim();
  let quantity: number | null = null;
  const m = /^(\d+(?:[./]\d+)?)\s*(.*)$/.exec(s);
  if (m) {
    quantity = m[1].includes("/") ? Number(m[1].split("/")[0]) / Number(m[1].split("/")[1]) : Number(m[1]);
    s = m[2];
    const mixed = /^(\d+)\s*\/\s*(\d+)/.exec(s);
    if (mixed) {
      quantity += Number(mixed[1]) / Number(mixed[2]);
      s = s.slice(mixed[0].length).trim();
    }
  }
  let unitName: string | null = null;
  const first = s.split(" ")[0] ?? "";
  if (UNIT_ALIASES[first]) {
    unitName = UNIT_ALIASES[first];
    s = s.slice(first.length).trim();
  }
  s = s.replace(/^(?:של)\s+/, "");
  return { name: s || line.trim(), quantity: quantity && quantity > 0 ? Math.round(quantity * 1000) / 1000 : null, unitName };
}

const INGREDIENT_HEADERS = /^(?:מצרכים|רכיבים|חומרים|ingredients)\s*:?\s*$/i;
const INSTRUCTION_HEADERS = /^(?:אופן ההכנה|הוראות(?: הכנה)?|הכנה|שלבי ההכנה|instructions|directions|method)\s*:?\s*$/i;

/** Parses pasted recipe text: title on the first line, then ingredients and instructions sections. */
export function parseRecipeText(text: string): ImportedRecipe {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const title = lines[0]?.replace(/^#+\s*/, "") ?? "מתכון מיובא";
  const ingredients: (IngredientInput & { unitName: string | null })[] = [];
  const steps: string[] = [];
  let section: "none" | "ingredients" | "instructions" = "none";
  for (const line of lines.slice(1)) {
    if (INGREDIENT_HEADERS.test(line)) { section = "ingredients"; continue; }
    if (INSTRUCTION_HEADERS.test(line)) { section = "instructions"; continue; }
    if (section === "instructions") steps.push(line);
    else if (section === "ingredients") ingredients.push(parseIngredientLine(line));
    else if (/^\s*(?:[-*•]|\d+[.)])\s*/.test(line) || /^\d/.test(line)) ingredients.push(parseIngredientLine(line));
    else steps.push(line);
  }
  return { title: title.slice(0, 120), description: null, instructions: steps.join("\n"), servings: null, prepMinutes: null, imageUrl: null, sourceUrl: null, ingredients, tags: [] };
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  return v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
}

function textOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") {
    const o = v as { text?: unknown; name?: unknown };
    return textOf(o.text ?? o.name ?? "");
  }
  return "";
}

function instructionsOf(v: unknown): string[] {
  const out: string[] = [];
  for (const item of asArray(v as unknown[])) {
    if (typeof item === "string") {
      out.push(...htmlToText(item).split("\n").map((s) => s.replace(/\t/g, " ").trim()).filter(Boolean));
    } else if (item && typeof item === "object") {
      const o = item as { "@type"?: string; itemListElement?: unknown; text?: unknown; name?: unknown };
      if (o.itemListElement) out.push(...instructionsOf(o.itemListElement));
      else {
        const t = textOf(o.text ?? o.name);
        if (t) out.push(...htmlToText(t).split("\n").map((s) => s.replace(/\t/g, " ").trim()).filter(Boolean));
      }
    }
  }
  return out;
}

function minutesOf(iso: unknown): number | null {
  if (typeof iso !== "string") return null;
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(iso);
  if (!m) return null;
  const total = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return total || null;
}

function findRecipeNode(node: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipeNode(n);
      if (r) return r;
    }
    return null;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    const types = asArray(o["@type"] as string | string[]);
    if (types.includes("Recipe")) return o;
    if (o["@graph"]) return findRecipeNode(o["@graph"]);
  }
  return null;
}

export function parseRecipeHtml(html: string, sourceUrl: string | null): ImportedRecipe | null {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const r = findRecipeNode(data);
    if (!r) continue;
    const image = asArray(r.image as unknown)[0];
    const imageUrl = typeof image === "string" ? image : image && typeof image === "object" ? textOf((image as { url?: unknown }).url) || null : null;
    const yieldText = textOf(asArray(r.recipeYield as unknown)[0]);
    const servings = yieldText ? Number(/\d+/.exec(yieldText)?.[0] ?? "") || null : null;
    const ingredients = asArray(r.recipeIngredient as unknown).map((i) => parseIngredientLine(htmlToText(textOf(i)).replace(/\t/g, " ")));
    const tags = [textOf(r.recipeCategory), textOf(r.recipeCuisine), ...asArray(r.keywords as string | string[]).flatMap((k) => String(k).split(","))]
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    return {
      title: htmlToText(textOf(r.name)).replace(/\t/g, " ").trim().slice(0, 120) || "מתכון מיובא",
      description: htmlToText(textOf(r.description)).replace(/\t/g, " ").trim().slice(0, 1000) || null,
      instructions: instructionsOf(r.recipeInstructions).join("\n"),
      servings,
      prepMinutes: minutesOf(r.totalTime) ?? minutesOf(r.cookTime) ?? minutesOf(r.prepTime),
      imageUrl: imageUrl && /^https:\/\//.test(imageUrl) ? imageUrl : null,
      sourceUrl,
      ingredients,
      tags,
    };
  }
  return null;
}

export async function importRecipeFromUrl(raw: string): Promise<ImportedRecipe> {
  let url: URL;
  try {
    url = await assertPublicUrl(raw);
  } catch (err) {
    throw new RecipeImportError(err instanceof ReceiptLinkError ? err.message : "הקישור לא תקין");
  }
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Stocking/0.1; +https://github.com/ofekshlin/stocking)", "Accept-Language": "he,en;q=0.8" },
    signal: AbortSignal.timeout(12000),
  }).catch(() => null);
  if (!res) throw new RecipeImportError("לא הצלחנו לפתוח את הקישור");
  if (!res.ok) throw new RecipeImportError("האתר לא אפשר לקרוא את הדף (" + res.status + "). אפשר להעתיק את המתכון ולהדביק אותו כטקסט.");
  const html = await res.text();
  const parsed = parseRecipeHtml(html, url.toString());
  if (!parsed) {
    throw new RecipeImportError("לא נמצאו בדף נתוני מתכון מובנים. בסרטונים של טיקטוק, אינסטגרם ויוטיוב לרוב אין כאלה; אפשר להעתיק את תיאור המתכון ולהדביק אותו כטקסט.");
  }
  return parsed;
}
