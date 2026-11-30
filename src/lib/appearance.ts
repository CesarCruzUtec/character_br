import { storageGet, storageSet } from "./saves";

export const THEMES = [
  {
    id: "arcade",
    name: "Arcade",
    blurb: "Fighting-game select screen",
    swatch: ["#07060d", "#ffd60a", "#ff2e4c"],
  },
  {
    id: "editorial",
    name: "Editorial",
    blurb: "Magazine poster on paper",
    swatch: ["#f3eee4", "#17140f", "#b3261e"],
  },
  {
    id: "cards",
    name: "Trading Cards",
    blurb: "Holographic collectibles",
    swatch: ["#0c1220", "#a78bfa", "#78dcff"],
  },
  {
    id: "cinematic",
    name: "Cinematic",
    blurb: "Full-bleed art, minimal chrome",
    swatch: ["#000000", "#e8dcc2", "#57524a"],
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export type MotionPref = "system" | "reduce" | "full";

export const DEFAULT_THEME: ThemeId = "arcade";
export const DEFAULT_MOTION: MotionPref = "system";

export const THEME_KEY = "appearance_theme";
export const MOTION_KEY = "appearance_motion";

const themeIds = new Set<string>(THEMES.map((t) => t.id));

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && themeIds.has(v);
}

export function isMotionPref(v: unknown): v is MotionPref {
  return v === "system" || v === "reduce" || v === "full";
}

// ─── Tiny external store so components can useSyncExternalStore ───────────

const listeners = new Set<() => void>();

export function subscribeAppearance(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === MOTION_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function readTheme(): ThemeId {
  const v = storageGet(THEME_KEY);
  return isThemeId(v) ? v : DEFAULT_THEME;
}

export function readMotion(): MotionPref {
  const v = storageGet(MOTION_KEY);
  return isMotionPref(v) ? v : DEFAULT_MOTION;
}

export function writeTheme(theme: ThemeId) {
  storageSet(THEME_KEY, theme);
  listeners.forEach((l) => l());
}

export function writeMotion(motion: MotionPref) {
  storageSet(MOTION_KEY, motion);
  listeners.forEach((l) => l());
}

/**
 * Inline script for <head>: applies the saved theme before first paint so
 * there's no flash of the default theme. Kept dependency-free on purpose.
 */
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_KEY
)});var ok=${JSON.stringify([...themeIds])};if(ok.indexOf(t)<0)t=${JSON.stringify(
  DEFAULT_THEME
)};var m=localStorage.getItem(${JSON.stringify(MOTION_KEY)});var r=m==="reduce"||(m!=="full"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);var d=document.documentElement;d.setAttribute("data-theme",t);d.setAttribute("data-motion",r?"reduce":"full");}catch(e){}})();`;
