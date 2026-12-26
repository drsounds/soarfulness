// Notes, scales and tuning. Pure functions, no audio.

export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export const midiToHz = (note: number) => 440 * 2 ** ((note - 69) / 12);
export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/** "A4" for 69. */
export function noteName(note: number): string {
  const n = Math.round(note);
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

/** Semitones above the root that belong to each scale. */
export const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  pentatonicMajor: [0, 2, 4, 7, 9],
  pentatonicMinor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  wholeTone: [0, 2, 4, 6, 8, 10],
} as const;
export type ScaleId = keyof typeof SCALES;
export const SCALE_IDS = Object.keys(SCALES) as ScaleId[];

/** The scale note closest to `note` (a fractional MIDI number). */
export function nearestScaleNote(note: number, scale: readonly number[], root: number): number {
  const octave = Math.floor((note - root) / 12);
  let best = note;
  let bestDistance = Infinity;
  for (let o = octave - 1; o <= octave + 1; o++) {
    for (const step of scale) {
      const candidate = root + o * 12 + step;
      const distance = Math.abs(candidate - note);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = candidate;
      }
    }
  }
  return best;
}

/** Pulls `note` towards the scale: strength 0 leaves it alone, 1 lands exactly on the note. */
export function correctPitch(
  note: number,
  scale: readonly number[],
  root: number,
  strength: number,
): number {
  if (strength <= 0) return note;
  const target = nearestScaleNote(note, scale, root);
  return target + (note - target) * (1 - Math.min(1, strength));
}

/** The note `by` notes of the scale above (or below) `note`, which is one of them. */
export function stepInScale(
  note: number,
  scale: readonly number[],
  root: number,
  by: number,
): number {
  const way = Math.sign(by);
  for (let left = Math.abs(by); left > 0; left--)
    do note += way;
    while (!scale.includes((((note - root) % 12) + 12) % 12));
  return note;
}
