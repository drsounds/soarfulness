import { CHORD_SCALES, stepSemitones, type Key } from "./harmony";

/** A note as steps of the scale, so a song follows when the key or the scale changes. */
export type SongNote = {
  /** Where it starts and how long it lasts, in beats. */
  beat: number;
  beats: number;
  /** Steps of the scale above the key's lowest root (MIDI 0 .. 11). */
  step: number;
  /** Semitones above that step, for notes outside the scale. */
  alter: number;
};

/** A melody and its chords. It goes round and round. */
export type Song = {
  /** Its length. */
  beats: number;
  notes: SongNote[];
  /** Where each chord starts, the first one at 0. */
  chords: { beat: number; degree: number }[];
};

export function toStep(note: number, key: Key): { step: number; alter: number } {
  const above = Math.round(note) - key.root;
  const octave = Math.floor(above / 12);
  const pitch = above - octave * 12;
  const scale = CHORD_SCALES[key.scale];
  let i = scale.length - 1;
  while (scale[i] > pitch) i--;
  return { step: octave * 7 + i, alter: pitch - scale[i] };
}

export const fromStep = ({ step, alter }: { step: number; alter: number }, key: Key): number =>
  key.root + stepSemitones(step, key.scale) + alter;

/** The last entry that has begun at `beat`. The list is in order. */
export function indexAt(list: readonly { beat: number }[], beat: number): number {
  let i = list.length - 1;
  while (i >= 0 && list[i].beat > beat) i--;
  return i;
}

const isNumber = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const allNumbers = (v: unknown, keys: string[]) =>
  typeof v === "object" && v !== null && keys.every((k) => isNumber((v as never)[k]));

/** Checks a song that was read from storage. */
export function isSong(v: unknown): v is Song {
  if (!allNumbers(v, ["beats"])) return false;
  const { beats, notes, chords } = v as Song;
  return (
    beats > 0 &&
    Array.isArray(notes) &&
    notes.length > 0 &&
    notes.every((n) => allNumbers(n, ["beat", "beats", "step", "alter"])) &&
    Array.isArray(chords) &&
    chords.length > 0 &&
    chords.every(
      (c) => allNumbers(c, ["beat", "degree"]) && [0, 1, 2, 3, 4, 5, 6].includes(c.degree),
    )
  );
}
