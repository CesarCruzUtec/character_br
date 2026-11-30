"use client";

import { useEffect, useState } from "react";
import { Character } from "@/lib/types";
import { storageGet, storageSet } from "@/lib/saves";

/**
 * Per-character accent colour, taken from the character's first image.
 *
 * Cross-origin images can't be read from a canvas, so the image is loaded
 * through our same-origin /api/proxy-image. Results are cached in memory and
 * localStorage. Until (or if) extraction succeeds, a stable colour derived
 * from the character's name is used, so every character always has an accent.
 */

const CACHE_KEY = "accent_cache_v1";
const MAX_CACHE = 400;

let cache: Record<string, string> | null = null;
const inflight = new Map<string, Promise<string | null>>();

function loadCache(): Record<string, string> {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(storageGet(CACHE_KEY) ?? "{}");
    cache = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    cache = {};
  }
  return cache!;
}

function saveCache() {
  if (!cache) return;
  const entries = Object.entries(cache);
  if (entries.length > MAX_CACHE) cache = Object.fromEntries(entries.slice(-MAX_CACHE));
  storageSet(CACHE_KEY, JSON.stringify(cache));
}

/** Deterministic fallback hue from the name. */
export function fallbackAccent(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 70% 60%)`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Saturation-weighted average hue of the image, clamped to a readable tone. */
function extract(img: HTMLImageElement): string | null {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  // Average on the unit circle so reds near 0°/360° don't cancel out
  let x = 0, y = 0, wSum = 0, sSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // transparent
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (l < 0.12 || l > 0.92) continue; // near black/white carry no hue
    const w = s * s;
    x += Math.cos((h * Math.PI) / 180) * w;
    y += Math.sin((h * Math.PI) / 180) * w;
    wSum += w;
    sSum += s * w;
  }
  if (wSum < 1) return null; // essentially greyscale art
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const sat = Math.min(85, Math.max(45, (sSum / wSum) * 100));
  return `hsl(${Math.round(hue)} ${Math.round(sat)}% 60%)`;
}

function sameOrigin(url: string): boolean {
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

function computeAccent(url: string): Promise<string | null> {
  const existing = inflight.get(url);
  if (existing) return existing;
  const p = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        resolve(extract(img));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src =
      url.startsWith("data:") || sameOrigin(url)
        ? url
        : `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }).then((color) => {
    inflight.delete(url);
    const c = loadCache();
    // Cache misses too ("" = use fallback) so we don't refetch broken images
    c[url] = color ?? "";
    saveCache();
    return color;
  });
  inflight.set(url, p);
  return p;
}

export function useAccentColor(character: Character | null | undefined): string {
  const url = character?.images[0] ?? "";
  const fallback = fallbackAccent(character ? `${character.id}:${character.name}` : "");
  const [resolved, setResolved] = useState<{ url: string; color: string } | null>(null);

  useEffect(() => {
    if (!url) return;
    const cached = loadCache()[url];
    if (cached !== undefined) return; // read synchronously below
    let cancelled = false;
    computeAccent(url).then((color) => {
      if (!cancelled && color) setResolved({ url, color });
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!url) return fallback;
  if (resolved?.url === url) return resolved.color;
  const cached = typeof window !== "undefined" ? loadCache()[url] : undefined;
  return cached || fallback;
}
