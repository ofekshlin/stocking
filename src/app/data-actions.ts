"use server";

import { revalidatePath } from "next/cache";
import { requireLiveViewer } from "@/lib/viewer";
import { applyImport, ImportError, parseNotionExport, type ImportRow, type ImportTarget, type ParsedSource } from "@/lib/notion-import";
import { listLists } from "@/lib/shopping";

export interface ImportState {
  ok: boolean;
  message: string;
  sources?: ParsedSource[];
  lists?: { id: string; name: string }[];
  done?: boolean;
}

const MAX = 15 * 1024 * 1024;

export async function parseNotionAction(_prev: ImportState | null, fd: FormData): Promise<ImportState> {
  const v = await requireLiveViewer();
  try {
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) return { ok: false, message: "בחרו קובץ ייצוא מ־Notion (ZIP, CSV או Markdown)" };
    if (file.size > MAX) return { ok: false, message: "הקובץ גדול מדי (עד 15MB)" };
    const sources = parseNotionExport(file.name, Buffer.from(await file.arrayBuffer()));
    const lists = (await listLists(v.household.id)).map((l) => ({ id: l.id, name: l.name }));
    return { ok: true, message: "נמצאו " + sources.length + " רשימות. בדקו ובחרו לאן לייבא כל אחת.", sources, lists };
  } catch (err) {
    if (err instanceof ImportError) return { ok: false, message: err.message };
    console.error("[stocking] notion parse failed", err);
    return { ok: false, message: "משהו השתבש בקריאת הקובץ" };
  }
}

export async function applyNotionAction(_prev: ImportState | null, fd: FormData): Promise<ImportState> {
  const v = await requireLiveViewer();
  try {
    const payload = JSON.parse(String(fd.get("payload") ?? "[]")) as {
      target: ImportTarget;
      name: string;
      listId?: string | null;
      rows: ImportRow[];
      include: boolean;
    }[];
    const messages: string[] = [];
    for (const p of payload) {
      if (!p.include || !p.rows?.length) continue;
      if (!["shopping", "stock", "equipment", "custom_list"].includes(p.target)) continue;
      const rows = p.rows.slice(0, 2000).map((r) => ({
        name: String(r.name ?? "").slice(0, 200),
        quantity: typeof r.quantity === "number" && Number.isFinite(r.quantity) ? r.quantity : null,
        done: Boolean(r.done),
        note: r.note ? String(r.note).slice(0, 500) : null,
        location: null,
        source: "",
      })).filter((r) => r.name.trim());
      const res = await applyImport(v.household.id, v.userId, p.target, rows, { listId: p.listId ?? null, newListName: p.name });
      messages.push(p.name + ": " + res.message + (res.skipped ? " (" + res.skipped + " דולגו)" : ""));
    }
    revalidatePath("/", "layout");
    if (!messages.length) return { ok: false, message: "לא נבחרה אף רשימה לייבוא" };
    return { ok: true, message: messages.join(" · "), done: true };
  } catch (err) {
    console.error("[stocking] notion import failed", err);
    return { ok: false, message: "הייבוא נכשל" };
  }
}
