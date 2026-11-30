"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { THEMES, MotionPref } from "@/lib/appearance";
import { useAppearance } from "./AppearanceProvider";

const MOTION_OPTIONS: { id: MotionPref; label: string }[] = [
  { id: "system", label: "System" },
  { id: "reduce", label: "Reduced" },
  { id: "full", label: "Full" },
];

/** Floating appearance switcher, available on every page. */
export function AppearanceMenu() {
  const { theme, setTheme, motionPref, setMotionPref } = useAppearance();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape / outside click
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={panelRef} className="fixed bottom-4 right-4 z-[70]" data-appearance-menu>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Appearance"
            className="absolute bottom-12 right-0 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 shadow-2xl backdrop-blur-md"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
          >
            <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Theme
            </p>
            <div className="space-y-1">
              {THEMES.map((t) => {
                const active = t.id === theme;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    aria-pressed={active}
                    className={`flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "border-accent/60 bg-accent/10"
                        : "border-transparent hover:bg-zinc-800"
                    }`}
                  >
                    <span className="flex shrink-0 overflow-hidden rounded-md border border-zinc-700">
                      {t.swatch.map((c) => (
                        <span key={c} className="h-6 w-3" style={{ background: c }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-white">{t.name}</span>
                      <span className="block truncate text-[11px] text-zinc-500">{t.blurb}</span>
                    </span>
                    {active && <span className="text-xs text-accent">●</span>}
                  </button>
                );
              })}
            </div>

            <p className="mb-2 mt-4 px-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Motion
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 p-1">
              {MOTION_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMotionPref(m.id)}
                  aria-pressed={motionPref === m.id}
                  className={`rounded-md py-1.5 text-xs transition-colors ${
                    motionPref === m.id
                      ? "bg-accent text-accent-ink"
                      : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="mt-3 hidden px-1 text-[11px] leading-relaxed text-zinc-500 md:block">
              Tip: vote with <kbd className="rounded border border-zinc-700 px-1">←</kbd>{" "}
              <kbd className="rounded border border-zinc-700 px-1">→</kbd> during a match.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Appearance settings"
        title="Appearance"
        className="flex h-10 items-center justify-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/80 px-3 text-zinc-400 shadow-lg backdrop-blur-md transition-colors hover:text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3Z" />
          <circle cx="7.5" cy="11" r="1" fill="currentColor" />
          <circle cx="10" cy="7" r="1" fill="currentColor" />
          <circle cx="14.5" cy="7" r="1" fill="currentColor" />
        </svg>
        <span className="hidden text-xs font-medium sm:inline">Theme</span>
      </button>
    </div>
  );
}
