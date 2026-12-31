"use client";

// Client-side toast with optional undo, shared by the app screens.

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

interface ToastStore {
  toast: ToastState | null;
  showToast: (message: string, undo?: () => void) => void;
  dismissToast: () => void;
}

const Ctx = createContext<ToastStore | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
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

  const value = useMemo<ToastStore>(() => ({ toast, showToast, dismissToast }), [toast, showToast, dismissToast]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useToast(): ToastStore {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
