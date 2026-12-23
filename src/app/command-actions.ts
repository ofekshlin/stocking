"use server";

import { revalidatePath } from "next/cache";
import { requireLiveViewer } from "@/lib/viewer";
import { applyCommand, previewCommand, type CommandPreview } from "@/lib/command-runner";

export async function previewCommandAction(text: string, productId?: string | null): Promise<{ ok: boolean; preview?: CommandPreview; message?: string }> {
  const v = await requireLiveViewer();
  if (!text.trim()) return { ok: false, message: "כתבו או אמרו פקודה" };
  try {
    return { ok: true, preview: await previewCommand(v.household.id, text.trim().slice(0, 200), productId) };
  } catch (err) {
    console.error("[stocking] command preview failed", err);
    return { ok: false, message: "משהו השתבש, נסו שוב" };
  }
}

export async function applyCommandAction(text: string, productId?: string | null): Promise<{ ok: boolean; message: string }> {
  const v = await requireLiveViewer();
  try {
    const preview = await previewCommand(v.household.id, text.trim().slice(0, 200), productId);
    if (!preview.isUpdate || !preview.canApply) return { ok: false, message: preview.summary || "הפקודה לא ניתנת לביצוע" };
    const message = await applyCommand(v.household.id, v.userId, preview);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (err) {
    console.error("[stocking] command apply failed", err);
    return { ok: false, message: "משהו השתבש, נסו שוב" };
  }
}
