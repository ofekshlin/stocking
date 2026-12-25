"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Real-time sync between household members (SHL-93), using light polling:
 * every few seconds the client asks /api/sync for a fingerprint of the household data
 * and refreshes the current page only when something changed. Paused while hidden or offline.
 */
export function LiveSync({ intervalMs = 5000 }: { intervalMs?: number }) {
  const router = useRouter();
  const last = useRef<string | null>(null);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (!data.version) return;
        if (last.current !== null && last.current !== data.version) router.refresh();
        last.current = data.version;
      } catch {
        // offline or transient error; try again on the next tick
      }
    };
    const id = window.setInterval(check, intervalMs);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    void check();
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [router, intervalMs]);

  return null;
}
