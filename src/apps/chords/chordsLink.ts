import { useSyncExternalStore } from "react";

// What ChordsRuntime tells the chord display, and the display's tap back.

export type ChordNames = { now: string; next: string };

let names: ChordNames | null = null;
const listeners = new Set<() => void>();

export const chordsLink = {
  /** Set by a tap on the display; the runtime takes it on its next frame. */
  tapped: false,
  setNames(next: ChordNames | null) {
    if (next?.now === names?.now && next?.next === names?.next) return;
    names = next;
    for (const l of [...listeners]) l();
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The chord playing and the one to come; null while there are no chords. */
export const useChordNames = () =>
  useSyncExternalStore(
    subscribe,
    () => names,
    () => null,
  );
