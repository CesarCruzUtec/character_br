"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Character } from "@/lib/types";
import { useEffect, useState } from "react";
import { useAppearance } from "./AppearanceProvider";
import type { ThemeId } from "@/lib/appearance";

interface SortingAnimationProps {
  characters: Character[];
  roundName: string;
  onComplete: () => void;
}

type Phase = "shuffling" | "pairing" | "done";

const COPY: Record<ThemeId, { kicker: string; phases: Record<Phase, string> }> = {
  arcade: { kicker: "Get ready", phases: { shuffling: "Select your fighters", pairing: "Matchups locked", done: "Fight!" } },
  editorial: { kicker: "In this issue", phases: { shuffling: "Assembling the lineup", pairing: "The matchups", done: "Read on" } },
  cards: { kicker: "New hand", phases: { shuffling: "Shuffling the deck", pairing: "Dealing the pairs", done: "Draw!" } },
  cinematic: { kicker: "Now showing", phases: { shuffling: "Tonight's cast", pairing: "The pairings", done: "Action" } },
};

const AVATAR_SHAPE: Record<ThemeId, string> = {
  arcade: "h-14 w-14 rounded-none border-2 border-accent md:h-16 md:w-16",
  editorial: "h-16 w-12 rounded-none grayscale md:h-20 md:w-16",
  cards: "h-16 w-12 rounded-md border-2 border-accent/60 md:h-20 md:w-14",
  cinematic: "h-14 w-14 rounded-full opacity-80 md:h-16 md:w-16",
};

interface Scatter {
  fromX: number;
  fromY: number;
  midX: [number, number];
  midY: [number, number];
}

function makeScatter(n: number): Scatter[] {
  const r = () => Math.random() - 0.5;
  return Array.from({ length: n }, () => ({
    fromX: r() * 400,
    fromY: r() * 400,
    midX: [r() * 200, r() * 200],
    midY: [r() * 100, r() * 100],
  }));
}

export function SortingAnimation({
  characters,
  roundName,
  onComplete,
}: SortingAnimationProps) {
  const { theme, reducedMotion } = useAppearance();
  const [phase, setPhase] = useState<Phase>("shuffling");
  // Random offsets are created once (lazy init), not on every render
  const [scatter] = useState(() => makeScatter(characters.length));
  const copy = COPY[theme];
  const total = reducedMotion ? 1200 : 3000;

  useEffect(() => {
    const timer1 = setTimeout(() => setPhase("pairing"), total / 2);
    const timer2 = setTimeout(() => {
      setPhase("done");
      onComplete();
    }, total);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [onComplete, total]);

  // Create pairs for display
  const pairs: [Character, Character | null][] = [];
  for (let i = 0; i < characters.length; i += 2) {
    pairs.push([characters[i], i + 1 < characters.length ? characters[i + 1] : null]);
  }

  const isArcade = theme === "arcade";
  const isEditorial = theme === "editorial";
  const isCinematic = theme === "cinematic";

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/95 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Cinematic letterbox */}
        {isCinematic && (
          <>
            <motion.div className="absolute inset-x-0 top-0 bg-black" initial={{ height: 0 }} animate={{ height: "12vh" }} transition={{ duration: 0.8 }} />
            <motion.div className="absolute inset-x-0 bottom-0 bg-black" initial={{ height: 0 }} animate={{ height: "12vh" }} transition={{ duration: 0.8 }} />
          </>
        )}

        {copy.kicker && (
          <motion.p
            className={`mb-2 text-[11px] uppercase tracking-[0.4em] ${isArcade ? "text-red-400" : "text-zinc-500"}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            {copy.kicker}
          </motion.p>
        )}

        {/* Title */}
        <motion.h2
          className={`mb-2 px-4 text-center text-white ${
            isArcade
              ? "text-6xl uppercase italic md:text-8xl"
              : isEditorial
              ? "text-5xl font-semibold italic md:text-7xl"
              : isCinematic
              ? "text-5xl italic tracking-[0.08em] md:text-7xl"
              : "text-4xl tracking-wider md:text-5xl"
          }`}
          style={{
            fontFamily: "var(--font-display)",
            ...(isArcade ? { textShadow: "5px 5px 0 var(--color-red-400)" } : {}),
          }}
          initial={isArcade ? { scale: 2.5, opacity: 0 } : { y: -30, opacity: 0 }}
          animate={isArcade ? { scale: 1, opacity: 1 } : { y: 0, opacity: 1 }}
          transition={isArcade ? { type: "spring", stiffness: 500, damping: 20, delay: 0.15 } : { delay: 0.2, duration: isCinematic ? 1 : 0.4 }}
        >
          {roundName}
        </motion.h2>

        <motion.p
          className={`mb-8 text-sm uppercase tracking-widest ${phase === "done" && isArcade ? "text-accent" : "text-zinc-500"}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          {copy.phases[phase]}
        </motion.p>

        {/* Character avatars shuffling */}
        <div className="flex max-w-4xl flex-wrap items-center justify-center gap-3 px-4">
          {characters.map((char, i) => {
            const s = scatter[i] ?? { fromX: 0, fromY: 0, midX: [0, 0], midY: [0, 0] };
            return (
              <motion.div
                key={String(char.id)}
                className={`relative overflow-hidden border border-zinc-700 bg-zinc-900 ${AVATAR_SHAPE[theme]}`}
                initial={{ x: s.fromX, y: s.fromY, opacity: 0, scale: 0 }}
                animate={
                  phase === "shuffling"
                    ? {
                        x: [s.midX[0], s.midX[1], 0],
                        y: [s.midY[0], s.midY[1], 0],
                        opacity: 1,
                        scale: 1,
                        rotate: theme === "cards" ? [0, 180, 0] : [0, 360, 0],
                      }
                    : phase === "pairing"
                    ? { x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }
                    : { opacity: 0.6, scale: 0.8 }
                }
                transition={{
                  duration: phase === "shuffling" ? 1.2 : 0.8,
                  delay: Math.min(i * 0.05, 1),
                  ease: "easeInOut",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={char.images[0]} alt={char.name} className="h-full w-full object-cover" />
              </motion.div>
            );
          })}
        </div>

        {/* Pairings */}
        {phase === "pairing" && (
          <motion.div
            className="mt-8 flex flex-col items-center gap-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            {pairs.slice(0, 6).map(([c1, c2], i) => (
              <motion.div
                key={i}
                className="flex items-center gap-3 text-sm text-zinc-300"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.15 }}
              >
                <span className="font-medium text-zinc-200">{c1.name}</span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-widest ${isArcade ? "text-red-400" : "text-zinc-500"}`}
                  style={isEditorial || isCinematic ? { fontFamily: "var(--font-display)", fontStyle: "italic", textTransform: "none", fontSize: "0.9rem" } : undefined}
                >
                  {isEditorial ? "vs." : isCinematic ? "and" : "VS"}
                </span>
                <span className="font-medium text-zinc-200">{c2 ? c2.name : "BYE"}</span>
              </motion.div>
            ))}
            {pairs.length > 6 && (
              <span className="text-[10px] uppercase tracking-widest text-zinc-600">
                +{pairs.length - 6} more matches
              </span>
            )}
          </motion.div>
        )}

        {/* Progress bar */}
        <motion.div
          className={`mt-8 w-64 overflow-hidden bg-zinc-800 ${isArcade ? "h-2 -skew-x-12" : "h-px rounded-full"}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          <motion.div
            className="h-full bg-accent"
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: total / 1000, ease: "linear" }}
          />
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
