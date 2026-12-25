"use client";

// Client-side demo store for the sample-data screens: product quantities,
// shopping list check state and a toast with optional undo. Replaced by
// database-backed state in later milestones.

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { SAMPLE_PRODUCTS, SAMPLE_SHOPPING } from "@/lib/sample-data";

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

interface DemoStore {
  quantities: Record<string, number>;
  adjustQuantity: (id: string, delta: number) => void;
  markUsed: (id: string) => void;
  checked: Record<string, boolean>;
  toggleChecked: (id: string) => void;
  toast: ToastState | null;
  showToast: (message: string, undo?: () => void) => void;
  dismissToast: () => void;
}

const Ctx = createContext<DemoStore | null>(null);

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const initialQuantities = useMemo(() => Object.fromEntries(SAMPLE_PRODUCTS.map((p) => [p.id, p.quantity])), []);
  const initialChecked = useMemo(
    () => Object.fromEntries(SAMPLE_SHOPPING.flatMap((d) => d.items).map((i) => [i.id, Boolean(i.done)])),
    [],
  );
  const [quantities, setQuantities] = useState<Record<string, number>>(initialQuantities);
  const [checked, setChecked] = useState<Record<string, boolean>>(initialChecked);
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  const dismissToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, undo?: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    counter.current += 1;
    setToast({ id: counter.current, message, undo });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const adjustQuantity = useCallback((id: string, delta: number) => {
    setQuantities((q) => ({ ...q, [id]: Math.max(0, round2((q[id] ?? 0) + delta)) }));
  }, []);

  const markUsed = useCallback(
    (id: string) => {
      const product = SAMPLE_PRODUCTS.find((p) => p.id === id);
      if (!product) return;
      const before = quantities[id] ?? product.quantity;
      if (before <= 0) return;
      const step = product.step;
      setQuantities((q) => ({ ...q, [id]: Math.max(0, round2((q[id] ?? 0) - step)) }));
      showToast("נרשם שימוש: " + product.name, () => {
        setQuantities((q) => ({ ...q, [id]: round2((q[id] ?? 0) + step) }));
      });
    },
    [quantities, showToast],
  );

  const toggleChecked = useCallback((id: string) => {
    setChecked((c) => ({ ...c, [id]: !c[id] }));
  }, []);

  const value = useMemo<DemoStore>(
    () => ({ quantities, adjustQuantity, markUsed, checked, toggleChecked, toast, showToast, dismissToast }),
    [quantities, adjustQuantity, markUsed, checked, toggleChecked, toast, showToast, dismissToast],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDemoStore(): DemoStore {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDemoStore must be used inside DemoStoreProvider");
  return ctx;
}
