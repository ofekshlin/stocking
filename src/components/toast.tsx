"use client";

import { useToast } from "@/components/toast-store";

export function Toast() {
  const { toast, dismissToast } = useToast();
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
