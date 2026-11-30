"use client";

import { motion } from "framer-motion";
import { useAppearance } from "./AppearanceProvider";

/** The "VS" mark on the seam between the two contenders, styled per theme. */
export function VsBadge() {
  const { theme } = useAppearance();

  if (theme === "editorial") {
    return (
      <motion.div
        className="flex h-14 w-14 items-center justify-center rounded-full border border-white bg-zinc-950 md:h-16 md:w-16"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, delay: 0.3 }}
      >
        <span className="text-xl italic text-white md:text-2xl" style={{ fontFamily: "var(--font-display)" }}>
          vs.
        </span>
      </motion.div>
    );
  }

  if (theme === "cards") {
    return (
      <motion.div
        className="flex h-12 w-12 rotate-45 items-center justify-center border-2 border-accent bg-zinc-900 shadow-[0_0_30px_-5px_var(--accent)] md:h-14 md:w-14"
        initial={{ scale: 0, rotate: -135 }}
        animate={{ scale: 1, rotate: 45 }}
        transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.3 }}
      >
        <span className="-rotate-45 text-sm font-bold text-accent" style={{ fontFamily: "var(--font-display)" }}>
          VS
        </span>
      </motion.div>
    );
  }

  if (theme === "cinematic") {
    return (
      <motion.span
        className="select-none text-lg italic tracking-[0.4em] text-zinc-300 md:text-xl"
        style={{ fontFamily: "var(--font-display)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 0.5 }}
      >
        versus
      </motion.span>
    );
  }

  return (
    <motion.span
      className="select-none text-6xl italic text-accent md:text-8xl"
      style={{
        fontFamily: "var(--font-display)",
        WebkitTextStroke: "2px #07060d",
        textShadow: "5px 5px 0 var(--color-red-400)",
      }}
      initial={{ scale: 3, opacity: 0, rotate: -12 }}
      animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={{ type: "spring", stiffness: 600, damping: 18, delay: 0.25 }}
    >
      VS
    </motion.span>
  );
}

/** Progress through the current round's matches, styled per theme. */
export function MatchProgress({ total, current }: { total: number; current: number }) {
  const { theme } = useAppearance();
  const label = `Match ${current + 1} of ${total}`;

  if (theme === "editorial") {
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      <div className="mx-auto flex max-w-md items-center gap-3 text-[11px] uppercase tracking-[0.25em] text-zinc-500" aria-label={label}>
        <span style={{ fontFamily: "var(--font-display)" }} className="text-base italic normal-case tracking-normal text-white">
          {pad(current + 1)}
        </span>
        <div className="relative h-px flex-1 bg-zinc-700">
          <div className="absolute inset-y-0 left-0 bg-white" style={{ width: `${((current + 1) / total) * 100}%` }} />
        </div>
        <span>{pad(total)}</span>
      </div>
    );
  }

  if (theme === "cards") {
    return (
      <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-1.5" aria-label={label}>
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            className={`h-3 w-2 rounded-[2px] border transition-colors ${
              i < current
                ? "border-accent/50 bg-accent/40"
                : i === current
                ? "border-accent bg-accent shadow-[0_0_8px_var(--accent)]"
                : "border-zinc-700 bg-transparent"
            }`}
          />
        ))}
      </div>
    );
  }

  if (theme === "cinematic") {
    return (
      <div className="mx-auto h-px max-w-xs bg-zinc-800" aria-label={label}>
        <motion.div
          className="h-full bg-accent"
          initial={false}
          animate={{ width: `${((current + 1) / total) * 100}%` }}
          transition={{ duration: 1, ease: "easeInOut" }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-lg items-center gap-1" role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current + 1}>
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={`h-2.5 flex-1 -skew-x-12 ${
            i < current ? "bg-accent" : i === current ? "animate-pulse bg-red-400" : "bg-zinc-800"
          }`}
        />
      ))}
    </div>
  );
}
