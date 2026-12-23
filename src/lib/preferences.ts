// User appearance preferences: theme mode, color palette and font size.
// Stored locally per device/user until accounts exist (SHL-88+); later these
// can be synced to the user_preferences table.

export const THEME_MODES = ["light", "dark", "auto"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const FONT_SIZES = ["small", "regular", "large"] as const;
export type FontSize = (typeof FONT_SIZES)[number];

export const PALETTES = [
  { id: "sage", name: "ירוק מרווה", swatches: ["#1F7A5A", "#D97736", "#F7F6F2"], themeColor: { light: "#F7F6F2", dark: "#111614" } },
  { id: "ocean", name: "כחול ים", swatches: ["#1F6FA8", "#E08A2E", "#F3F6F8"], themeColor: { light: "#F3F6F8", dark: "#0F1418" } },
  { id: "terracotta", name: "טרקוטה", swatches: ["#B8502E", "#3F7D6A", "#F8F4F0"], themeColor: { light: "#F8F4F0", dark: "#171210" } },
  { id: "lavender", name: "לבנדר", swatches: ["#6D4FB3", "#D97736", "#F6F4F9"], themeColor: { light: "#F6F4F9", dark: "#131118" } },
] as const;
export type PaletteId = (typeof PALETTES)[number]["id"];

export interface Preferences {
  theme: ThemeMode;
  palette: PaletteId;
  fontSize: FontSize;
}

export const DEFAULT_PREFERENCES: Preferences = { theme: "auto", palette: "sage", fontSize: "regular" };
export const PREFERENCES_KEY = "stocking.preferences.v1";

export function isThemeMode(v: unknown): v is ThemeMode {
  return typeof v === "string" && (THEME_MODES as readonly string[]).includes(v);
}
export function isFontSize(v: unknown): v is FontSize {
  return typeof v === "string" && (FONT_SIZES as readonly string[]).includes(v);
}
export function isPalette(v: unknown): v is PaletteId {
  return typeof v === "string" && PALETTES.some((p) => p.id === v);
}

/** Parse stored JSON, falling back to defaults for missing or invalid fields. */
export function parsePreferences(raw: string | null | undefined): Preferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const obj = JSON.parse(raw) as Partial<Record<keyof Preferences, unknown>>;
    return {
      theme: isThemeMode(obj.theme) ? obj.theme : DEFAULT_PREFERENCES.theme,
      palette: isPalette(obj.palette) ? obj.palette : DEFAULT_PREFERENCES.palette,
      fontSize: isFontSize(obj.fontSize) ? obj.fontSize : DEFAULT_PREFERENCES.fontSize,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): "light" | "dark" {
  if (mode === "auto") return prefersDark ? "dark" : "light";
  return mode;
}

/**
 * Inline script that applies saved preferences before first paint to avoid a
 * flash of the wrong theme. Kept dependency-free and tiny on purpose.
 */
export const PREFERENCES_BOOT_SCRIPT =
  "(function(){try{var d=document.documentElement;var p={};try{p=JSON.parse(localStorage.getItem(" +
  JSON.stringify(PREFERENCES_KEY) +
  ")||'{}')||{}}catch(e){}" +
  "var t=['light','dark','auto'].indexOf(p.theme)>=0?p.theme:'auto';" +
  "var pal=['sage','ocean','terracotta','lavender'].indexOf(p.palette)>=0?p.palette:'sage';" +
  "var f=['small','regular','large'].indexOf(p.fontSize)>=0?p.fontSize:'regular';" +
  "var dark=t==='dark'||(t==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);" +
  "d.setAttribute('data-theme',dark?'dark':'light');d.setAttribute('data-theme-mode',t);" +
  "d.setAttribute('data-palette',pal);d.setAttribute('data-font-size',f);}catch(e){}})();";
