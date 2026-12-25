// SHL-111: imports a shared Israeli barcode -> Hebrew name table from the public
// price-transparency files (PriceFull) published by Shufersal at prices.shufersal.co.il.
// Usage: node scripts/import-israeli-barcodes.mjs [--stores=1,5,20,300,844] [--dir=path-with-xml]
// Writes to TURSO_DATABASE_URL when set, otherwise ./local.db.
import { createClient } from "@libsql/client";
import { gunzipSync } from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const stores = (args.stores || "1,5,20,300,844").split(",");

function decodeEntities(s) {
  return s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function parseItems(xml, out) {
  for (const m of xml.matchAll(/<Item>([\s\S]*?)<\/Item>/g)) {
    const it = m[1];
    const code = /<ItemCode>(.*?)<\/ItemCode>/.exec(it)?.[1]?.trim();
    const name = /<ItemName>(.*?)<\/ItemName>/.exec(it)?.[1]?.trim();
    let brand = /<ManufactureName>(.*?)<\/ManufactureName>/.exec(it)?.[1]?.trim() ?? "";
    if (!code || !name || !/^\d{8,14}$/.test(code)) continue;
    if (["לא ידוע", "כללי", ".", "-"].includes(brand)) brand = "";
    if (!out.has(code)) out.set(code, { name: decodeEntities(name).replace(/\s+/g, " "), brand: decodeEntities(brand) || null });
  }
}

async function downloadStore(store) {
  const res = await fetch(`https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=${store}`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`listing failed for store ${store}: ${res.status}`);
  const html = await res.text();
  const url = /https:\/\/pricesprodpublic[^"']*PriceFull[^"']*/.exec(html)?.[0]?.replace(/&amp;/g, "&");
  if (!url) throw new Error(`no PriceFull file for store ${store}`);
  const file = await fetch(url);
  if (!file.ok) throw new Error(`download failed for store ${store}: ${file.status}`);
  const buf = Buffer.from(await file.arrayBuffer());
  return (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8");
}

const table = new Map();
if (args.dir) {
  for (const f of readdirSync(args.dir).filter((f) => f.endsWith(".xml"))) parseItems(readFileSync(join(args.dir, f), "utf8"), table);
} else {
  for (const s of stores) {
    try {
      parseItems(await downloadStore(s.trim()), table);
      console.log(`store ${s}: total unique barcodes ${table.size}`);
    } catch (err) {
      console.warn(String(err.message || err));
    }
  }
}
if (!table.size) {
  console.error("No barcodes found");
  process.exit(1);
}

const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });
const existing = await client.execute("select id, code from barcodes where household_id is null");
const byCode = new Map(existing.rows.map((r) => [String(r.code), String(r.id)]));
let inserted = 0;
let updated = 0;
const entries = [...table.entries()];
for (let i = 0; i < entries.length; i += 200) {
  const batch = entries.slice(i, i + 200).map(([code, v]) => {
    const id = byCode.get(code);
    if (id) {
      updated++;
      return { sql: "update barcodes set name = ?, brand = ?, source = 'shufersal' where id = ?", args: [v.name, v.brand, id] };
    }
    inserted++;
    return { sql: "insert into barcodes (id, household_id, product_id, code, name, brand, source) values (?, null, null, ?, ?, ?, 'shufersal')", args: [randomUUID(), code, v.name, v.brand] };
  });
  await client.batch(batch, "write");
}
console.log(`Imported ${table.size} barcodes (${inserted} new, ${updated} updated) into ${url.startsWith("file:") ? url : "hosted database"}`);
client.close();
