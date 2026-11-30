"use client";

import { useState, useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, type TargetAndTransition, type Transition } from "framer-motion";
import { Character } from "@/lib/types";
import { useAppearance } from "./AppearanceProvider";
import { useAccentColor } from "@/hooks/useAccentColor";
import type { ThemeId } from "@/lib/appearance";

const LONG_PRESS_MS = 500;
const MOBILE_QUERY = "(max-width: 767px)";

interface MatchCardProps {
  character: Character;
  onVote: (character: Character) => void;
  onHoverStart: (character: Character) => void;
  onHoverEnd: (character: Character) => void;
  side: "left" | "right";
  isHovered: boolean;
  isOtherHovered: boolean;
  /** Round label shown by themes that print it on the card (editorial/cards). */
  roundName?: string;
  // Audio — passed so mobile modal can control playback directly
  musicEnabled?: boolean;
  playAudio?: (id: string, url: string) => void;
  pauseAudio?: (id: string) => void;
}

// ─── Client-only environment flags (no setState-in-effect) ─────────────────

const noopSubscribe = () => () => {};
function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useIsMobile() {
  return useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);
}
function useMounted() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

// ─── Per-theme motion ──────────────────────────────────────────────────────

function panelMotion(
  theme: ThemeId,
  isLeft: boolean,
  isHovered: boolean,
  isOtherHovered: boolean
): { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition; transition: Transition } {
  const dir = isLeft ? -1 : 1;
  const grow = isHovered ? 1.1 : isOtherHovered ? 0.9 : 1;
  switch (theme) {
    default:
      return {
        initial: { x: dir * 500, opacity: 0 },
        animate: {
          x: 0,
          opacity: 1,
          flexGrow: grow,
          filter: isOtherHovered ? "grayscale(0.85) brightness(0.55)" : "grayscale(0) brightness(1)",
        },
        exit: { x: dir * 600, opacity: 0, pointerEvents: "none" },
        transition: { type: "spring", stiffness: 420, damping: 30 },
      };
    case "editorial":
      return {
        initial: { y: 24, opacity: 0 },
        animate: {
          y: 0,
          opacity: isOtherHovered ? 0.55 : 1,
          flexGrow: grow,
          filter: isOtherHovered ? "grayscale(0.6)" : "grayscale(0)",
        },
        exit: { y: -24, opacity: 0, pointerEvents: "none" },
        transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
      };
    case "cards":
      return {
        initial: { y: 80, rotate: dir * 8, opacity: 0 },
        animate: {
          y: 0,
          rotate: 0,
          opacity: 1,
          flexGrow: 1,
          filter: isOtherHovered ? "brightness(0.6) saturate(0.7)" : "brightness(1) saturate(1)",
        },
        exit: { y: -120, rotate: dir * -12, opacity: 0, pointerEvents: "none" },
        transition: { type: "spring", stiffness: 220, damping: 24 },
      };
    case "cinematic":
      return {
        initial: { opacity: 0 },
        animate: {
          opacity: 1,
          flexGrow: grow,
          filter: isOtherHovered ? "brightness(0.35)" : "brightness(1)",
        },
        exit: { opacity: 0, pointerEvents: "none" },
        transition: { duration: 0.9, ease: "easeInOut" },
      };
  }
}

// ─── Shared image layer with crossfade ─────────────────────────────────────

interface ArtProps {
  images: { src: string; index: number }[];
  activeIndex: number | undefined;
  alt: string;
  className: string;
  onError: (index: number) => void;
}

function Art({ images, activeIndex, alt, className, onError }: ArtProps) {
  if (images.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <span className="text-6xl opacity-60">🎭</span>
      </div>
    );
  }
  return (
    <>
      {images.map(({ src, index }) => (
        <motion.img
          key={`${index}-${src}`}
          src={src}
          alt={alt}
          draggable={false}
          className={className}
          initial={false}
          animate={{ opacity: index === activeIndex ? 1 : 0 }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
          onError={() => onError(index)}
        />
      ))}
    </>
  );
}

// ─── Component ─────────────────────────────────────────────────────────────

export function MatchCard({
  character,
  onVote,
  onHoverStart,
  onHoverEnd,
  side,
  isHovered,
  isOtherHovered,
  roundName,
  musicEnabled = false,
  playAudio,
  pauseAudio,
}: MatchCardProps) {
  const { theme, reducedMotion } = useAppearance();
  const accent = useAccentColor(character);
  const isMobile = useIsMobile();
  const mounted = useMounted();

  // Track failures per image so one broken URL doesn't hide the others
  const [failedImages, setFailedImages] = useState<Set<number>>(() => new Set());
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const workingImages = character.images
    .map((src, index) => ({ src, index }))
    .filter(({ index }) => !failedImages.has(index));
  const activeImage = workingImages.length > 0
    ? workingImages[currentImageIndex % workingImages.length]
    : null;
  const markFailed = useCallback(
    (index: number) => setFailedImages((prev) => new Set(prev).add(index)),
    []
  );
  const [showInfoModal, setShowInfoModal] = useState(false);

  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didLongPress = useRef(false);
  const tiltRef = useRef<HTMLDivElement>(null);

  // Cycle through images smoothly
  const workingCount = workingImages.length;
  useEffect(() => {
    if (workingCount <= 1) return;
    const interval = setInterval(() => {
      setCurrentImageIndex((prev) => (prev + 1) % workingCount);
    }, 3000);
    return () => clearInterval(interval);
  }, [workingCount]);

  const handleMouseEnter = useCallback(() => {
    onHoverStart(character);
  }, [character, onHoverStart]);

  const handleMouseLeave = useCallback(() => {
    onHoverEnd(character);
    // Reset trading-card tilt
    const el = tiltRef.current;
    if (el) {
      el.style.transform = "";
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    }
  }, [character, onHoverEnd]);

  // ── Long-press logic (touch only) ──────────────────────────────────

  const cancelLongPress = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!isMobile) return;
      // Only handle touch/pen; ignore mouse on mobile-sized windows
      if (e.pointerType === "mouse") return;
      didLongPress.current = false;
      longPressTimer.current = setTimeout(() => {
        didLongPress.current = true;
        setShowInfoModal(true);
        // Start audio on long-press (this IS a user gesture on mobile)
        if (musicEnabled && character.music && playAudio) {
          playAudio(String(character.id), character.music);
        }
      }, LONG_PRESS_MS);
    },
    [isMobile, musicEnabled, character, playAudio]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isMobile) return;
      if (e.pointerType === "mouse") return;
      cancelLongPress();
      // If it wasn't a long press → vote
      if (!didLongPress.current) {
        onVote(character);
      }
    },
    [isMobile, cancelLongPress, character, onVote]
  );

  // Trading-card tilt + holo position (mouse only, written straight to the DOM)
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (theme !== "cards" || reducedMotion || e.pointerType !== "mouse") return;
      const el = tiltRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(900px) rotateY(${(px - 0.5) * 16}deg) rotateX(${(0.5 - py) * 16}deg) scale(1.03)`;
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
    },
    [theme, reducedMotion]
  );

  // Desktop click
  const handleClick = useCallback(() => {
    if (isMobile) return; // handled by pointer events on mobile
    onVote(character);
  }, [isMobile, character, onVote]);

  const isLeft = side === "left";
  const m = panelMotion(theme, isLeft, isHovered, isOtherHovered);
  const musicPlaying = isHovered && musicEnabled && !!character.music;
  const accentStyle = { "--char-accent": accent } as React.CSSProperties;

  const panelClass = {
    arcade: isLeft ? "arcade-panel-left" : "arcade-panel-right",
    editorial: "p-3 md:p-6",
    cards: "flex items-center justify-center p-4 md:p-8",
    cinematic: "",
  }[theme];

  return (
    <>
      <motion.div
        className={`relative min-h-0 flex-1 cursor-pointer select-none overflow-hidden ${panelClass}`}
        style={accentStyle}
        initial={m.initial}
        animate={m.animate}
        exit={m.exit}
        transition={m.transition}
        onHoverStart={handleMouseEnter}
        onHoverEnd={handleMouseLeave}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerMove={handlePointerMove}
        onPointerCancel={cancelLongPress}
        onPointerLeave={cancelLongPress}
        aria-label={`Vote for ${character.name}`}
      >
        {theme === "arcade" && (
          <>
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle at ${isLeft ? "30%" : "70%"} 60%, color-mix(in srgb, var(--char-accent) 45%, transparent), transparent 70%),
                  radial-gradient(color-mix(in srgb, var(--char-accent) 25%, transparent) 1px, transparent 1.5px) 0 0 / 7px 7px,
                  var(--background)`,
              }}
            />
            <Art
              images={workingImages}
              activeIndex={activeImage?.index}
              alt={character.name}
              onError={markFailed}
              className={`absolute inset-x-4 bottom-0 top-10 h-[calc(100%-2.5rem)] w-[calc(100%-2rem)] object-contain ${
                isLeft ? "object-left-bottom md:pr-16" : "object-right-bottom md:pl-16"
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 to-transparent" />
            <span
              className={`absolute top-4 z-10 px-2 py-0.5 text-sm font-bold ${
                isLeft ? "left-4 bg-accent text-accent-ink md:left-6" : "right-4 bg-red-400 text-white md:right-6"
              }`}
              style={{ fontFamily: "var(--font-display)" }}
            >
              {isLeft ? "1P" : "2P"}
            </span>
            <motion.h2
              className={`arcade-name absolute bottom-12 z-10 max-w-[85%] text-5xl uppercase leading-none text-white md:bottom-10 md:text-7xl ${
                isLeft ? "left-5 md:left-8" : "right-5 text-right md:right-24"
              }`}
              style={{ fontFamily: "var(--font-display)" }}
              animate={{ scale: isHovered ? 1.06 : 1 }}
            >
              {character.name}
            </motion.h2>
            <MusicBadge show={!!character.music} className={`top-12 ${isLeft ? "left-4 md:left-6" : "right-4 md:right-6"}`} />
          </>
        )}

        {theme === "editorial" && (
          <motion.div
            className="relative flex h-full flex-col border border-white/80 bg-zinc-950 p-3 md:p-5"
            animate={{ y: isHovered ? -4 : 0, boxShadow: isHovered ? "8px 8px 0 0 var(--color-white)" : "0px 0px 0 0 var(--color-white)" }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
          >
            <div className="flex items-baseline justify-between gap-3 border-b border-white/80 pb-2 text-[10px] uppercase tracking-[0.25em] text-zinc-500">
              <span>{isLeft ? "Contender I" : "Contender II"}</span>
              <span className="flex items-center gap-2">
                {character.music && <span>♪ Soundtrack</span>}
                <span className="inline-block h-2.5 w-2.5 bg-char" aria-hidden />
              </span>
            </div>
            <h2
              className="mt-2 line-clamp-2 text-4xl font-semibold italic leading-[0.95] text-white md:text-6xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {character.name}
            </h2>
            <div className="relative mt-3 min-h-0 flex-1 overflow-hidden bg-zinc-900">
              <Art
                images={workingImages}
                activeIndex={activeImage?.index}
                alt={character.name}
                onError={markFailed}
                className="absolute inset-0 h-full w-full object-contain"
              />
            </div>
          </motion.div>
        )}

        {theme === "cards" && (
          <div
            ref={tiltRef}
            className="relative aspect-[5/7] h-full max-h-[78vh] max-w-full rounded-2xl p-[3px] shadow-2xl transition-transform duration-150 ease-out will-change-transform"
            style={{
              background:
                "linear-gradient(145deg, var(--char-accent), color-mix(in srgb, var(--char-accent) 30%, white), var(--char-accent))",
              boxShadow: isHovered
                ? "0 30px 60px -15px color-mix(in srgb, var(--char-accent) 55%, transparent)"
                : "0 20px 40px -20px rgba(0,0,0,0.8)",
            }}
          >
            <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(1.25rem-3px)] bg-zinc-900">
              <div className="flex items-center justify-between gap-2 px-3 pb-1.5 pt-2.5">
                <h2
                  className="truncate text-lg font-bold tracking-wide text-white md:text-2xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {character.name}
                </h2>
                {character.music && <span className="text-sm text-char">♪</span>}
              </div>
              <div
                className="relative mx-2.5 min-h-0 flex-1 overflow-hidden rounded-lg border border-white/10"
                style={{
                  background:
                    "radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--char-accent) 45%, transparent), transparent 75%), var(--color-zinc-950)",
                }}
              >
                <Art
                  images={workingImages}
                  activeIndex={activeImage?.index}
                  alt={character.name}
                  onError={markFailed}
                  className="absolute inset-0 h-full w-full object-contain"
                />
              </div>
              <div className="flex items-center justify-between px-3 py-2 text-[9px] uppercase tracking-widest text-zinc-500">
                <span>{roundName ?? ""}</span>
                <span>#{String(character.id).slice(0, 12)}</span>
              </div>
              {/* Holographic foil */}
              <div
                className={`holo pointer-events-none absolute inset-0 transition-opacity duration-300 ${
                  isHovered ? "opacity-100" : "opacity-30"
                }`}
              />
            </div>
          </div>
        )}

        {theme === "cinematic" && (
          <>
            <div className="absolute inset-0 overflow-hidden bg-black">
              {activeImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeImage.src}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-2xl"
                />
              )}
              <div
                className={`absolute inset-0 ${musicPlaying ? "music-pulse" : "opacity-30"}`}
                style={{
                  background: `radial-gradient(ellipse at ${isLeft ? "40%" : "60%"} 55%, color-mix(in srgb, var(--char-accent) 55%, transparent), transparent 65%)`,
                }}
              />
              <Art
                images={workingImages}
                activeIndex={activeImage?.index}
                alt={character.name}
                onError={markFailed}
                className="absolute inset-x-0 bottom-0 top-6 h-[calc(100%-1.5rem)] w-full object-contain object-bottom"
              />
              <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black via-black/60 to-transparent" />
            </div>
            <div className={`absolute bottom-12 z-10 md:bottom-10 ${isLeft ? "left-6 md:left-10" : "right-6 text-right md:right-10"}`}>
              <motion.h2
                className="text-4xl font-medium italic leading-none text-white md:text-6xl"
                style={{ fontFamily: "var(--font-display)" }}
                animate={{ letterSpacing: isHovered ? "0.06em" : "0.02em" }}
                transition={{ duration: 0.8 }}
              >
                {character.name}
              </motion.h2>
              <div
                className={`mt-3 h-px bg-char transition-all duration-700 ${isLeft ? "" : "ml-auto"} ${isHovered ? "w-40" : "w-16"}`}
              />
            </div>
          </>
        )}

        {/* Long-press hint — mobile only */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center md:hidden">
          <span className="rounded-full bg-black/50 px-3 py-1 text-[10px] uppercase tracking-widest text-zinc-400 backdrop-blur-sm">
            Hold for info · Tap to vote
          </span>
        </div>
      </motion.div>

      {/* Info modal — rendered in a portal so it's never clipped by the card */}
      {mounted && createPortal(
        <AnimatePresence>
          {showInfoModal && (
            <motion.div
              className="fixed inset-0 z-[100] flex items-end justify-center p-4 md:hidden"
              style={accentStyle}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setShowInfoModal(false);
                if (musicEnabled && character.music && pauseAudio) {
                  pauseAudio(String(character.id));
                }
              }}
            >
              {/* Backdrop */}
              <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

              {/* Sheet */}
              <motion.div
                className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl"
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 60, opacity: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="h-1 w-full bg-char" />
                {/* Character image */}
                <div className="w-full overflow-hidden bg-zinc-950" style={{ aspectRatio: "4/3" }}>
                  {activeImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeImage.src}
                      alt={character.name}
                      className="h-full w-full object-contain"
                    />
                  )}
                </div>

                <div className="px-5 pb-5 pt-4">
                  <h3
                    className="text-2xl tracking-wider text-white"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {character.name}
                  </h3>

                  <div className="mt-5 flex gap-3">
                    <button
                      onClick={() => {
                        setShowInfoModal(false);
                        // Pause audio when closing without voting
                        if (musicEnabled && character.music && pauseAudio) {
                          pauseAudio(String(character.id));
                        }
                      }}
                      className="flex-1 rounded-lg border border-zinc-700 py-3 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-800"
                    >
                      Close
                    </button>
                    <button
                      onClick={() => {
                        setShowInfoModal(false);
                        // Pause audio then vote (next match will reset audio)
                        if (musicEnabled && character.music && pauseAudio) {
                          pauseAudio(String(character.id));
                        }
                        onVote(character);
                      }}
                      className="flex-1 rounded-lg bg-accent py-3 text-sm font-semibold uppercase tracking-wider text-accent-ink transition-colors hover:bg-accent-hover"
                    >
                      Vote ✓
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}

function MusicBadge({ show, className }: { show: boolean; className: string }) {
  if (!show) return null;
  return (
    <motion.div
      className={`absolute z-10 flex h-7 w-7 items-center justify-center rounded-full border border-zinc-600/50 bg-zinc-900/60 text-xs text-white backdrop-blur-sm ${className}`}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ delay: 0.3 }}
    >
      ♪
    </motion.div>
  );
}
