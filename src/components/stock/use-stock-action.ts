"use client";

import { useTransition } from "react";
import { useDemoStore } from "@/components/demo-store";
import { undoAction, type StockActionResult } from "@/app/stock-actions";

type Action = (fd: FormData) => Promise<StockActionResult>;

/** Runs a stock server action and shows the result in the toast, with an undo button when possible. */
export function useStockAction() {
  const { showToast } = useDemoStore();
  const [pending, start] = useTransition();

  const run = (action: Action, data: Record<string, string | number | null | undefined>, onDone?: (r: StockActionResult) => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) fd.set(k, String(v));
    start(async () => {
      const res = await action(fd);
      if (res.ok && res.movementId) {
        const movementId = res.movementId;
        showToast(res.message, () => {
          const undoFd = new FormData();
          undoFd.set("movementId", movementId);
          start(async () => {
            const u = await undoAction(undoFd);
            showToast(u.message);
          });
        });
      } else {
        showToast(res.message);
      }
      onDone?.(res);
    });
  };

  return { run, pending };
}
