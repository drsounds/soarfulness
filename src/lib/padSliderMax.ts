// Per-slider maximum overrides for the PadSliders in the bottom-mode short
// menus. A slider's built-in max stays the default; the user can type a
// higher (or lower) top for one slider, which is kept in localStorage and
// shared live between every PadSlider with the same id.

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "soarfulness:padSliderMax:v1";

type MaxMap = Record<string, number>;

let cache: MaxMap | null = null;
const listeners = new Set<() => void>();

function read(): MaxMap {
  if (cache) return cache;
  cache = {};
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v)) cache[k] = v;
      }
    }
  } catch {
    // Unreadable storage: no overrides.
  }
  return cache;
}

function write(next: MaxMap) {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the override still holds for this session.
  }
  for (const l of listeners) l();
}

/** Parses typed max input; null for empty/invalid (= back to default). */
export function parseMaxInput(text: string, min: number): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n <= min) return null;
  return n;
}

export function setPadSliderMax(id: string, max: number | null) {
  const next = { ...read() };
  if (max === null) delete next[id];
  else next[id] = max;
  write(next);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The override for `id`, or undefined when the default max applies. */
export function usePadSliderMax(id: string): number | undefined {
  return useSyncExternalStore(
    subscribe,
    () => read()[id],
    () => undefined,
  );
}
