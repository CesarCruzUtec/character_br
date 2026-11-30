"use client";

import { motion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { Character, Round } from "@/lib/types";
import { BracketTree } from "./BracketTree";
import { useAccentColor } from "@/hooks/useAccentColor";
import { useAppearance } from "./AppearanceProvider";

interface BracketSummaryProps {
  winner: Character;
  rounds: Round[];
  losersByRound: Map<string, Character[]>;
  onPlayAgain: () => void;
}

const CONFETTI_COLORS = [
  "var(--accent)",
  "var(--char-accent)",
  "var(--foreground)",
  "var(--color-zinc-500)",
  "var(--accent-hover)",
];

function makeConfetti() {
  return Array.from({ length: 40 }, (_, i) => ({
    left: Math.random() * 100,
    x: (Math.random() - 0.5) * 200,
    duration: 2 + Math.random() * 2,
    delay: Math.random() * 1.5,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  }));
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function BracketSummary({
  winner,
  rounds,
  losersByRound,
  onPlayAgain,
}: BracketSummaryProps) {
  const { theme, reducedMotion } = useAppearance();
  const accent = useAccentColor(winner);
  const eliminations = Array.from(losersByRound.entries()).reverse();
  // Random confetti generated once (lazy init keeps render pure)
  const [confetti] = useState(makeConfetti);
  const [view, setView] = useState<"bracket" | "eliminations">("bracket");
  const summaryRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = useCallback(async () => {
    if (!summaryRef.current) return;
    setDownloading(true);

    const root = document.documentElement;
    // Collect all img elements on the page (we capture the full page)
    const images = Array.from(document.querySelectorAll("img"));
    const originalSrcs = images.map((img) => img.src);

    try {
      // Convert every image to a base64 data URL via the proxy so
      // html-to-image never has to make cross-origin requests itself.
      await Promise.all(
        images.map(async (img, i) => {
          const src = originalSrcs[i];
          // Skip inlined/blob URLs and same-origin images (no CORS issue there)
          if (src.startsWith("data:") || src.startsWith("blob:")) return;
          if (src.startsWith(window.location.origin + "/")) return;

          try {
            const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(src)}`;
            const res = await fetch(proxyUrl);
            if (!res.ok) return; // leave original on failure
            const blob = await res.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            img.src = dataUrl;
            await new Promise<void>((resolve) => {
              if (img.complete) return resolve();
              img.onload = () => resolve();
              img.onerror = () => resolve();
            });
          } catch {
            // If proxy fails, leave the original src in place
          }
        })
      );

      // Let the bracket expand to full width and hide decorative textures
      root.setAttribute("data-exporting", "");
      await nextFrame();

      const fullWidth = root.scrollWidth;
      const fullHeight = root.scrollHeight;
      const background =
        getComputedStyle(root).getPropertyValue("--background").trim() || "#09090b";

      const dataUrl = await toPng(root, {
        backgroundColor: background,
        pixelRatio: 2,
        cacheBust: true,
        width: fullWidth,
        height: fullHeight,
        // Leave the floating appearance button out of the picture
        filter: (node) =>
          !(node instanceof HTMLElement && node.hasAttribute("data-appearance-menu")),
      });

      const link = document.createElement("a");
      link.download = `tournament-summary-${winner.name}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Failed to generate summary image:", err);
    } finally {
      root.removeAttribute("data-exporting");
      images.forEach((img, i) => {
        img.src = originalSrcs[i];
      });
      setDownloading(false);
    }
  }, [winner]);

  const championTitle = {
    arcade: "WINNER!",
    editorial: "The Champion",
    cards: "Legendary",
    cinematic: "Starring",
  }[theme];

  return (
    <div
      ref={summaryRef}
      className="mx-auto max-w-6xl px-4 py-8"
      style={{ "--char-accent": accent } as React.CSSProperties}
    >
      {/* Winner Section */}
      <motion.div
        className="mb-12 text-center"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.5 }}
      >
        <motion.div
          animate={{ rotate: [0, -3, 3, -3, 0] }}
          transition={{ duration: 0.5, delay: 1 }}
        >
          <h2
            className={`mb-4 text-accent ${
              theme === "editorial" || theme === "cinematic"
                ? "text-4xl italic md:text-5xl"
                : theme === "arcade"
                ? "text-5xl italic md:text-6xl"
                : "text-4xl tracking-wider md:text-5xl"
            }`}
            style={{ fontFamily: "var(--font-display)" }}
          >
            {championTitle}
          </h2>
        </motion.div>

        <motion.div
          className="mx-auto inline-block overflow-hidden rounded-2xl border border-accent/30 bg-zinc-900 shadow-2xl"
          style={{ boxShadow: "0 25px 60px -20px color-mix(in srgb, var(--char-accent) 50%, transparent)" }}
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          <div className="h-1 w-full bg-char" />
          <div className="mx-auto h-48 w-48 md:h-64 md:w-64">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={winner.images[0]}
              alt={winner.name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="max-w-xs p-5 md:max-w-sm">
            <h3
              className="text-2xl tracking-wider text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {winner.name}
            </h3>
          </div>
        </motion.div>
      </motion.div>

      {/* Confetti effect */}
      {!reducedMotion && (
        <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
          {confetti.map((c, i) => (
            <motion.div
              key={i}
              className={`absolute h-2 w-2 ${theme === "arcade" || theme === "editorial" ? "" : "rounded-full"}`}
              style={{ left: `${c.left}%`, backgroundColor: c.color }}
              initial={{ y: -20, opacity: 1, rotate: 0 }}
              animate={{
                y: typeof window !== "undefined" ? window.innerHeight + 20 : 1000,
                opacity: 0,
                rotate: 720,
                x: c.x,
              }}
              transition={{ duration: c.duration, delay: c.delay, ease: "easeIn" }}
            />
          ))}
        </div>
      )}

      {/* Bracket / eliminations */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.5 }}
      >
        <div className="mb-6 flex flex-col items-center gap-3">
          <h3
            className="text-xl tracking-wider text-zinc-400"
            style={{ fontFamily: "var(--font-display)" }}
          >
            TOURNAMENT SUMMARY
          </h3>
          <div className="inline-flex rounded-lg border border-zinc-800 p-1" role="tablist">
            {(["bracket", "eliminations"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`rounded-md px-4 py-1.5 text-xs font-medium uppercase tracking-wider transition-colors ${
                  view === v ? "bg-accent text-accent-ink" : "text-zinc-400 hover:text-white"
                }`}
              >
                {v === "bracket" ? "Bracket" : "Eliminations"}
              </button>
            ))}
          </div>
        </div>

        {view === "bracket" ? (
          <BracketTree rounds={rounds} champion={winner} />
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {eliminations.map(([roundName, losers], roundIdx) => (
              <motion.div
                key={roundName}
                className="rounded-xl border border-zinc-800/50 bg-zinc-900/50 p-4"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: roundIdx * 0.1 }}
              >
                <h4 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                  Eliminated in {roundName}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {losers.map((char) => (
                    <div
                      key={String(char.id)}
                      className="flex items-center gap-2 rounded-lg bg-zinc-800/50 px-3 py-2"
                    >
                      <div className="h-7 w-7 overflow-hidden rounded-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={char.images[0]}
                          alt={char.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="text-sm text-zinc-300">{char.name}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Actions */}
      <motion.div
        className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.5 }}
      >
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="rounded-lg border border-accent/30 bg-zinc-900 px-8 py-3 text-sm font-semibold uppercase tracking-wider text-accent transition-all hover:bg-zinc-800 active:scale-95 disabled:opacity-50"
        >
          {downloading ? "Generating..." : "Download Summary"}
        </button>
        <button
          onClick={onPlayAgain}
          className="rounded-lg bg-accent px-8 py-3 text-sm font-semibold uppercase tracking-wider text-accent-ink transition-all hover:bg-accent-hover active:scale-95"
        >
          Play Again
        </button>
      </motion.div>
    </div>
  );
}
