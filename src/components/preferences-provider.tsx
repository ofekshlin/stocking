"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  DEFAULT_PREFERENCES,
  PALETTES,
  PREFERENCES_KEY,
  parsePreferences,
  resolveTheme,
  type FontSize,
  type PaletteId,
  type Preferences,
  type ThemeMode,
} from "@/lib/preferences";

interface PreferencesContextValue extends Preferences {
  resolvedTheme: "light" | "dark";
  setTheme: (t: ThemeMode) => void;
  setPalette: (p: PaletteId) => void;
  setFontSize: (f: FontSize) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedPrefs: Preferences = { ...DEFAULT_PREFERENCES };

function subscribePrefs(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFERENCES_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getPrefsSnapshot(): Preferences {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PREFERENCES_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedPrefs = parsePreferences(raw);
  }
  return cachedPrefs;
}

const serverPrefs: Preferences = { ...DEFAULT_PREFERENCES };
const getServerPrefs = () => serverPrefs;

function subscribeDark(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyToDom(prefs: Preferences, resolved: "light" | "dark") {
  const d = document.documentElement;
  d.setAttribute("data-theme", resolved);
  d.setAttribute("data-theme-mode", prefs.theme);
  d.setAttribute("data-palette", prefs.palette);
  d.setAttribute("data-font-size", prefs.fontSize);
  const palette = PALETTES.find((p) => p.id === prefs.palette) ?? PALETTES[0];
  const color = palette.themeColor[resolved];
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const prefs = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, getServerPrefs);
  const prefersDark = useSyncExternalStore(subscribeDark, systemPrefersDark, () => false);

  const resolvedTheme = resolveTheme(prefs.theme, prefersDark);

  useEffect(() => {
    applyToDom(prefs, resolvedTheme);
  }, [prefs, resolvedTheme]);

  const update = useCallback((patch: Partial<Preferences>) => {
    const next = { ...getPrefsSnapshot(), ...patch };
    cachedPrefs = next;
    try {
      const raw = JSON.stringify(next);
      window.localStorage.setItem(PREFERENCES_KEY, raw);
      cachedRaw = raw;
    } catch {
      // Storage may be unavailable (private mode); keep the in-memory value.
      cachedRaw = undefined;
    }
    listeners.forEach((l) => l());
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ...prefs,
      resolvedTheme,
      setTheme: (theme) => update({ theme }),
      setPalette: (palette) => update({ palette }),
      setFontSize: (fontSize) => update({ fontSize }),
    }),
    [prefs, resolvedTheme, update],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
