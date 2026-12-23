"use client";

import { useDemoStore } from "@/components/demo-store";

export function Toast() {
  const { toast, dismissToast } = useDemoStore();
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite" key={toast.id}>
      <span>{toast.message}</span>
      {toast.undo ? (
        <button
          type="button"
          onClick={() => {
            toast.undo?.();
            dismissToast();
          }}
        >
          ביטול
        </button>
      ) : (
        <button type="button" onClick={dismissToast} aria-label="סגירה">
          ✕
        </button>
      )}
    </div>
  );
}
