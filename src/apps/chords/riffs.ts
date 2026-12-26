import { gapSemitones } from "./harmony";

// What the fingers of the melody hand play. A riff is written as places in the chord, 0 for its root
// and on upwards through its notes, octave after octave, so it fits any chord.

/** The type of riff each finger plays, from the index finger to the little one. */
export const RIFFS = ["arpeggio", "leaps", "octaves", "cascade"] as const;
export type RiffId = (typeof RIFFS)[number];

/** `n`: how many notes the chord has, so that i + n is i an octave up. A bar of half beats. */
const PLACES: Record<RiffId, (n: number) => readonly number[]> = {
  arpeggio: () => [0, 1, 2, 3, 4, 3, 2, 1],
  leaps: () => [1, 3, 0, 2, 4, 1, 5, 3],
  octaves: (n) => [0, n, 2, 2 + n, 1, 1 + n, 2, n],
  cascade: () => [5, 3, 4, 2, 3, 1, 2, 0],
};

/** The highest place a riff goes to: two octaves up. */
const topOf = (n: number) => 2 * n;

/** Semitones above the lowest root, for a place in a chord given as semitones 0..11 in order. */
const heightOf = (place: number, chord: readonly number[]) =>
  chord[place % chord.length] + 12 * Math.floor(place / chord.length);

/**
 * The riff's notes in this chord. `gap`: the fewest steps of the scale between two notes in a row;
 * a note closer than that goes on to the next one of the chord that is far enough.
 */
export function riffNotes(riff: RiffId, chord: readonly number[], gap: number): number[] {
  const n = chord.length;
  const top = topOf(n);
  const least = gapSemitones(gap);
  const wanted = PLACES[riff](n).map((p) => Math.min(p, top));
  const out: number[] = [];
  wanted.forEach((place, i) => {
    const last = out.at(-1);
    const far = (p: number) => last === undefined || Math.abs(heightOf(p, chord) - last) >= least;
    const way = i > 0 && place < wanted[i - 1] ? -1 : 1;
    const places = Array.from({ length: top + 1 }, (_, d) => [place + way * d, place - way * d]);
    const found = places.flat().find((p) => p >= 0 && p <= top && far(p)) ?? place;
    out.push(heightOf(found, chord));
  });
  return out;
}

/** The note a finger holds without riffs: root, third, fifth, octave. */
export const fingerNote = (finger: number, chord: readonly number[]) =>
  heightOf(finger < 3 ? finger : chord.length, chord);
