import { NOTE_NAMES } from "@/apps/theremin/music";

// Chords built on the degrees of a scale, and which one follows which. Pure functions.
// Degrees count from 0: 0 is the home chord (I), 4 the dominant (V).

/** The seven-note scales chords can be stacked from, in semitones above the key. */
export const CHORD_SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
} as const;
export type ChordScaleId = keyof typeof CHORD_SCALES;
export const CHORD_SCALE_IDS = Object.keys(CHORD_SCALES) as ChordScaleId[];

/** Which steps of the scale, counted from the chord's own root, make up the chord. */
export const CHORD_FORMATS = {
  triad: [0, 2, 4],
  seventh: [0, 2, 4, 6],
  // The fifth is left out: it only thickens the sound.
  ninth: [0, 2, 6, 8],
  sixth: [0, 2, 4, 5],
  sus2: [0, 1, 4],
  sus4: [0, 3, 4],
  fifth: [0, 4],
} as const;
export type ChordFormatId = keyof typeof CHORD_FORMATS;
export const CHORD_FORMAT_IDS = Object.keys(CHORD_FORMATS) as ChordFormatId[];

/** Fixed progressions; "fitting" picks the next chord by ear instead (nextFitting). */
export const PROGRESSIONS = {
  fitting: null,
  "I V VI IV": [0, 4, 5, 3],
  "I VI IV V": [0, 5, 3, 4],
  "II V I": [1, 4, 0],
  "VI IV I V": [5, 3, 0, 4],
  "I VII VI V": [0, 6, 5, 4],
  "I IV VII III VI II V": [0, 3, 6, 2, 5, 1, 4],
  "I II III IV V VI VII": [0, 1, 2, 3, 4, 5, 6],
} as const;
export type ProgressionId = keyof typeof PROGRESSIONS;
export const PROGRESSION_IDS = Object.keys(PROGRESSIONS) as ProgressionId[];

export type Key = { root: number; scale: ChordScaleId };

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Semitones above the key of a scale step, which may lie octaves away. */
export function stepSemitones(step: number, scale: ChordScaleId): number {
  return CHORD_SCALES[scale][mod(step, 7)] + 12 * Math.floor(step / 7);
}

/** The chord's notes above its own root, in semitones. */
export function chordSteps(degree: number, key: Key, format: ChordFormatId): number[] {
  const root = stepSemitones(degree, key.scale);
  return CHORD_FORMATS[format].map((s) => stepSemitones(degree + s, key.scale) - root);
}

/** The chord's root, 0 = C .. 11 = B. */
export const chordRoot = (degree: number, key: Key) =>
  mod(key.root + stepSemitones(degree, key.scale), 12);

/** "Am7" */
export function chordName(degree: number, key: Key, format: ChordFormatId): string {
  const root = NOTE_NAMES[chordRoot(degree, key)];
  if (format === "sus2" || format === "sus4") return root + format;
  if (format === "fifth") return `${root}5`;
  const [, third, fifth, seventh] = chordSteps(degree, key, "seventh");
  const minor = third === 3;
  const triad = !minor ? (fifth === 8 ? "+" : fifth === 6 ? "(♭5)" : "") : fifth === 6 ? "°" : "m";
  if (format === "triad") return root + triad;
  if (format === "sixth") return `${root}${triad}6`;
  const top = format === "ninth" ? "9" : "7";
  if (triad === "°") return root + (seventh === 9 ? `°${top}` : `ø${top}`);
  return root + triad + (seventh === 11 ? `maj${top}` : top);
}

/** Where each chord likes to go, the strongest move first. */
export const MOVES: readonly (readonly number[])[] = [
  [3, 4, 5, 1, 2],
  [4, 6, 3],
  [5, 3, 1],
  [4, 0, 1],
  [0, 5, 3],
  [3, 1, 4, 2],
  [0, 2, 5],
];

/**
 * The next chord that fits: a natural move from this one, preferring chords that hold the note
 * the hand is at (`note`, MIDI) and that haven't just been played.
 */
export function nextFitting(
  degree: number,
  key: Key,
  format: ChordFormatId,
  note: number | null,
  recent: readonly number[],
): number {
  let best = 0;
  let bestScore = Infinity;
  MOVES[degree].forEach((to, rank) => {
    const root = chordRoot(to, key);
    const holds =
      note !== null &&
      chordSteps(to, key, format).some((s) => mod(root + s - Math.round(note), 12) === 0);
    const score = rank - (holds ? 2.5 : 0) + (recent.includes(to) ? 1.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = to;
    }
  });
  return best;
}

/** Whether the chord has this note, 0 = C .. 11 = B. */
export const holdsPitch = (degree: number, key: Key, format: ChordFormatId, pitch: number) =>
  chordSteps(degree, key, format).some((s) => mod(chordRoot(degree, key) + s - pitch, 12) === 0);

/** The most natural chord to go to among all that have this note of the scale. */
export function chordWith(
  pitch: number,
  degree: number,
  key: Key,
  format: ChordFormatId,
  recent: readonly number[],
): number {
  const effort = (to: number) => {
    const rank = MOVES[degree].indexOf(to);
    return (rank < 0 ? 6 : rank) + (recent.includes(to) ? 1.5 : 0);
  };
  return [0, 1, 2, 3, 4, 5, 6]
    .filter((d) => holdsPitch(d, key, format, pitch))
    .reduce((best, d) => (effort(d) < effort(best) ? d : best));
}

/** The least distance in semitones for a step gap of 1 (any step), 2 (a third), 3 or 4. */
export const gapSemitones = (gap: number) => [0, 1, 3, 5, 7][gap] ?? 1;

/** The bass takes the root in this octave, and the chord lies above it. */
const BASS_LOW = 40;
const CHORD_LOW = 52;
/** Highest note a chord can reach before the hands change it. */
export const CHORD_TOP = 74;

/**
 * Notes (MIDI) for the chord: its root in the bass, and the inversion that moves least from the
 * one before among those whose top note, the one that is heard, moves at least the step gap.
 */
export function voiceChord(
  root: number,
  steps: readonly number[],
  before: readonly number[],
  gap = 1,
): number[] {
  const pitches = [...new Set(steps.map((s) => mod(root + s, 12)))];
  const from = before.length > 1 ? before.slice(1) : [57, 60, 64];
  let best: number[] = [];
  let bestMove = Infinity;
  for (let low = CHORD_LOW; low <= CHORD_TOP - 11; low++) {
    if (!pitches.includes(low % 12)) continue;
    const notes = pitches.map((p) => low + mod(p - low, 12)).sort((a, b) => a - b);
    const leap = before.length > 1 ? Math.abs(notes.at(-1)! - from.at(-1)!) : Infinity;
    const move = notes.reduce(
      (sum, n) => sum + Math.min(...from.map((f) => Math.abs(f - n))),
      Math.abs(notes[0] - from[0]) * 0.5 + (gap > 1 && leap < gapSemitones(gap) ? 100 - leap : 0),
    );
    if (move < bestMove) {
      bestMove = move;
      best = notes;
    }
  }
  return [BASS_LOW + mod(root - BASS_LOW, 12), ...best];
}

/**
 * Moves one note of the chord to the nearest place above (`by` > 0) or below that is free for it:
 * the lowest one goes over the others, or the highest one under them. The bass stays.
 */
export function moveNotes(chord: readonly number[], by: number): number[] {
  const [bass, ...notes] = chord;
  for (let i = 0; i < Math.abs(by); i++) {
    if (by > 0) notes.push(notes.shift()! + 12);
    else if (notes.at(-1)! - 12 > bass) notes.unshift(notes.pop()! - 12);
  }
  return [bass, ...notes];
}

/** A finger moves its note at most this many semitones more than it has to. */
const BEND_LIMIT = 4;

/**
 * Lets fingers change single notes of the chord: the first finger has the lowest note over the
 * bass, the next one the note above it, and so on. Each moves `by` places up (or down) to the
 * nearest note of the scale that fits the rest and is the step gap away, or closer when none is, or
 * stays when none fits.
 */
export function bendNotes(
  chord: readonly number[],
  fingers: readonly number[],
  by: number,
  key: Key,
  gap = 1,
): number[] {
  const out = [...chord];
  // With fewer notes than fingers, the last fingers share the top note.
  const places = new Set(fingers.map((f) => Math.min(1 + f, chord.length - 1)));
  for (const i of [...places].sort()) {
    const others = out.filter((_, j) => j !== i);
    for (let n = 0; n < Math.abs(by); n++) {
      const way = Math.sign(by);
      const far = nearestFit(out[i], others, way, key, n === 0 ? gapSemitones(gap) : 1);
      out[i] = far ?? nearestFit(out[i], others, way, key, 1) ?? out[i];
    }
  }
  return out;
}

function nearestFit(
  note: number,
  others: readonly number[],
  way: number,
  key: Key,
  least: number,
): number | null {
  const inScale = (n: number) => stepsOf(key.scale).includes(mod(n - key.root, 12));
  for (let d = least; d <= least + BEND_LIMIT; d++) {
    const n = note + way * d;
    // The same note twice is no change, and a semitone (or a ninth of one) under another rubs.
    const fits = others.every((o) => ![0, 1].includes(mod(Math.max(n, o) - Math.min(n, o), 12)));
    if (n > others[0] && inScale(n) && fits) return n;
  }
  return null;
}

const stepsOf = (scale: ChordScaleId): readonly number[] => CHORD_SCALES[scale];

/** The chord's notes as semitones above its root, 0..11 in order, each once. */
export const chordShape = (steps: readonly number[]) =>
  [...new Set(steps.map((s) => mod(s, 12)))].sort((a, b) => a - b);

/** The root (MIDI) for a melody over these notes of the chord: in the octave right above them. */
export function melodyRoot(root: number, chord: readonly number[]): number {
  const low = chord[1] + 12;
  return low + mod(root - low, 12);
}
