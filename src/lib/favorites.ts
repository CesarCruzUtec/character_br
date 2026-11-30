import { z } from "zod";
import { storageGet, storageSet } from "./saves";

const STORAGE_KEY = "tournament_favorites";

const FavoriteEntrySchema = z.object({
  id: z.string(), // pastebin ID
  name: z.string(), // user-given label or auto-generated
  addedAt: z.number(),
});

export type FavoriteEntry = z.infer<typeof FavoriteEntrySchema>;

function load(): FavoriteEntry[] {
  try {
    const data = JSON.parse(storageGet(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
      const r = FavoriteEntrySchema.safeParse(item);
      return r.success ? [r.data] : [];
    });
  } catch {
    return [];
  }
}

function save(favs: FavoriteEntry[]): void {
  storageSet(STORAGE_KEY, JSON.stringify(favs));
}

export function getFavorites(): FavoriteEntry[] {
  return load();
}

export function addFavorite(id: string, name?: string): FavoriteEntry[] {
  const favs = load();
  if (favs.some((f) => f.id === id)) return favs;
  const entry: FavoriteEntry = {
    id,
    name: name || id,
    addedAt: Date.now(),
  };
  const updated = [entry, ...favs];
  save(updated);
  return updated;
}

export function removeFavorite(id: string): FavoriteEntry[] {
  const favs = load().filter((f) => f.id !== id);
  save(favs);
  return favs;
}

export function isFavorite(id: string): boolean {
  return load().some((f) => f.id === id);
}

export function renameFavorite(id: string, name: string): FavoriteEntry[] {
  const favs = load().map((f) => (f.id === id ? { ...f, name } : f));
  save(favs);
  return favs;
}
