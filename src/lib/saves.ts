import { SaveSlot, SaveSlotSchema } from "./types";

const SAVES_KEY = "tournament_saves";
const AUTOSAVE_KEY = "tournament_autosave";

// --- Safe storage helpers (localStorage can throw in private mode / when full) ---

export function storageGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

export function storageRemove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// --- Autosave functions ---

export function getAutosave(): SaveSlot | null {
  const result = SaveSlotSchema.safeParse(parseJson(storageGet(AUTOSAVE_KEY)));
  return result.success ? result.data : null;
}

export function setAutosave(slot: SaveSlot) {
  storageSet(AUTOSAVE_KEY, JSON.stringify(slot));
}

export function clearAutosave() {
  storageRemove(AUTOSAVE_KEY);
}

// --- Regular save functions ---

/** Returns all valid save slots; corrupt/outdated entries are skipped. */
export function getSaveSlots(): SaveSlot[] {
  const data = parseJson(storageGet(SAVES_KEY));
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    const result = SaveSlotSchema.safeParse(item);
    return result.success ? [result.data] : [];
  });
}

function writeSaveSlots(slots: SaveSlot[]) {
  storageSet(SAVES_KEY, JSON.stringify(slots));
}

export function addSaveSlot(slot: SaveSlot) {
  writeSaveSlots([...getSaveSlots(), slot]);
}

export function removeSaveSlot(slotId: string) {
  writeSaveSlots(getSaveSlots().filter((s) => s.id !== slotId));
}

export function exportSaves(): string {
  return JSON.stringify(getSaveSlots(), null, 2);
}

/** Imports saves from JSON. Returns false if the file isn't a valid list of saves. */
export function importSaves(json: string): boolean {
  const data = parseJson(json);
  if (!Array.isArray(data)) return false;
  const parsed: SaveSlot[] = [];
  for (const item of data) {
    const result = SaveSlotSchema.safeParse(item);
    if (!result.success) return false;
    parsed.push(result.data);
  }
  const existing = getSaveSlots();
  const existingIds = new Set(existing.map((s) => s.id));
  writeSaveSlots([...existing, ...parsed.filter((s) => !existingIds.has(s.id))]);
  return true;
}

export function downloadSaves() {
  const json = exportSaves();
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "tournament-saves.json";
  a.click();
  // Revoking synchronously can cancel the download in some browsers
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
