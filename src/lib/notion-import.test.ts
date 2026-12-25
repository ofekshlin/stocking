import { describe, expect, it } from "vitest";
import { parseNotionExport, suggestTarget } from "./notion-import";
import { toCsv } from "./backup";

function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** Builds a stored (uncompressed) ZIP archive. */
function storedZip(files: Record<string, string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = Buffer.from(name, "utf8");
    const d = Buffer.from(content, "utf8");
    const crc = crc32(d);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(d.length, 18);
    local.writeUInt32LE(d.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(d.length, 20);
    central.writeUInt32LE(d.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, d);
    centrals.push(central, n);
    offset += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

describe("Notion import", () => {
  it("parses a CSV database export with Hebrew headers and quoted commas", () => {
    const csv = '\uFEFFשם,כמות,הערות\n"חלב, 3%",2,"לקפה"\nלחם,,\n';
    const [src] = parseNotionExport("Groceries List 0123456789abcdef0123456789abcdef.csv", Buffer.from(csv));
    expect(src.rows.map((r) => [r.name, r.quantity, r.note])).toEqual([["חלב, 3%", 2, "לקפה"], ["לחם", null, null]]);
    expect(src.suggestedTarget).toBe("stock");
    expect(src.suggestedName).toBe("Groceries List");
  });

  it("parses markdown checklists and keeps done state", () => {
    const md = "# רשימה\n- [ ] 2 חלב\n- [x] ביצים\n- מלפפונים\n- [ ] קפה × 2\n";
    const [src] = parseNotionExport("רשימת קניות זוגי.md", Buffer.from(md));
    expect(src.rows.map((r) => [r.name, r.quantity, r.done])).toEqual([["חלב", 2, false], ["ביצים", null, true], ["מלפפונים", null, false], ["קפה", 2, false]]);
    expect(src.suggestedTarget).toBe("shopping");
  });

  it("reads a ZIP export with several lists", () => {
    const zip = storedZip({
      "Export/Groceries List abc.csv": "Name\nMilk\nBread\n",
      "Export/Stayed at Home.csv": "Name,Location\nIron,Laundry\n",
    });
    const sources = parseNotionExport("export.zip", zip);
    expect(sources.map((s) => [s.suggestedName, s.suggestedTarget, s.rows.length])).toEqual([["Groceries List abc", "stock", 2], ["Stayed at Home", "equipment", 1]]);
  });

  it("suggests targets from file names", () => {
    expect(suggestTarget("Stayed at Home.csv")).toBe("equipment");
    expect(suggestTarget("רשימת קניות.csv")).toBe("shopping");
  });
});

describe("CSV export", () => {
  it("escapes quotes and adds a BOM", () => {
    const csv = toCsv(["a", "b"], [['x,"y"', 3]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"x,""y""",3');
  });
});
