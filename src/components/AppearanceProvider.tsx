"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { MotionConfig } from "framer-motion";
import {
  DEFAULT_MOTION,
  DEFAULT_THEME,
  MotionPref,
  ThemeId,
  readMotion,
  readTheme,
  subscribeAppearance,
  writeMotion,
  writeTheme,
} from "@/lib/appearance";

interface AppearanceContextValue {
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  motionPref: MotionPref;
  setMotionPref: (m: MotionPref) => void;
  /** Resolved: true when animations should be minimised. */
  reducedMotion: boolean;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeSystemMotion(cb: () => void) {
  const mq = window.matchMedia(REDUCE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeAppearance, readTheme, () => DEFAULT_THEME);
  const motionPref = useSyncExternalStore(subscribeAppearance, readMotion, () => DEFAULT_MOTION);
  const systemReduce = useSyncExternalStore(
    subscribeSystemMotion,
    () => window.matchMedia(REDUCE_QUERY).matches,
    () => false
  );
  const reducedMotion = motionPref === "reduce" || (motionPref === "system" && systemReduce);

  // Keep <html> attributes in sync (the boot script sets them before paint)
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-motion", reducedMotion ? "reduce" : "full");
  }, [theme, reducedMotion]);

  const value = useMemo(
    () => ({
      theme,
      setTheme: writeTheme,
      motionPref,
      setMotionPref: writeMotion,
      reducedMotion,
    }),
    [theme, motionPref, reducedMotion]
  );

  return (
    <AppearanceContext.Provider value={value}>
      <MotionConfig reducedMotion={reducedMotion ? "always" : "never"}>
        {children}
      </MotionConfig>
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance must be used within AppearanceProvider");
  return ctx;
}
