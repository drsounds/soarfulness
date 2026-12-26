import { useSyncExternalStore } from "react";
import type { RiffId } from "./riffs";

// What ChordsRuntime tells the chord display, and the display's tap back.

export type ChordView = {
  now: string;
  next: string;
  /** Notes the fingers have changed, or "". */
  changes: string;
  /** The type of riff the fingers play. */
  riff: RiffId | null;
  /** The next chord is asked for and comes on its beat. */
  waiting: boolean;
  /** The beat of the bar, from 0; null while the beat isn't shown. */
  beat: number | null;
  meter: number;
};

let view: ChordView | null = null;
const listeners = new Set<() => void>();

export const chordsLink = {
  /** Set by a tap on the display; the runtime takes it on its next frame. */
  tapped: false,
  setView(next: ChordView | null) {
    if (next === view || (next && view && same(next, view))) return;
    view = next;
    for (const l of [...listeners]) l();
  },
};

const same = (a: ChordView, b: ChordView) =>
  (Object.keys(a) as (keyof ChordView)[]).every((k) => a[k] === b[k]);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The chord playing and the one to come; null while there are no chords. */
export const useChordView = () =>
  useSyncExternalStore(
    subscribe,
    () => view,
    () => null,
  );
