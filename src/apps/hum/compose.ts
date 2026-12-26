import {
  CHORD_SCALES,
  chordRoot,
  chordSteps,
  MOVES,
  PROGRESSIONS,
  type ChordFormatId,
  type Key,
  type ProgressionId,
} from "@/apps/chords/harmony";
import { toStep, type Song, type SongNote } from "@/apps/chords/song";
import { nearestScaleNote } from "@/apps/theremin/music";
import type { HumKey, HumSnap } from "./settings";

// Makes a song of the notes Basic Pitch heard in a hummed phrase. They are only a guide: the tempo,
// the grid, the scale and the progression set under Chords decide, and the notes are fitted to them.
// Pure functions.

/** A note as it was hummed. */
export type HeardNote = {
  /** Seconds. */
  start: number;
  end: number;
  /** MIDI, with the fraction it was out of tune. */
  note: number;
  /** 0..1 */
  loudness: number;
};

export type ComposeOptions = Key & {
  format: ChordFormatId;
  progression: ProgressionId;
  tempo: number;
  meter: number;
  /** Beats; a song is always on a grid, so 0 is as fine as it gets. */
  melodyGrid: number;
  chordGrid: number;
  snap: HumSnap;
  key: HumKey;
};

/** Vibrato makes one note look like several with no pause between them. */
const SAME_NOTE_GAP = 0.05;
const SHORTEST = 0.07;
/** The grid of a song when none is set, in beats. */
const FINEST = 0.5;

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** One voice sings one note at a time: joins split notes and drops echoes and overtones. */
export function oneVoice(heard: readonly HeardNote[]): HeardNote[] {
  const out: HeardNote[] = [];
  for (const n of [...heard].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && Math.abs(last.note - n.note) < 0.7 && n.start - last.end < SAME_NOTE_GAP) {
      const [a, b] = [last.end - last.start, n.end - n.start];
      last.note = (last.note * a + n.note * b) / (a + b);
      last.end = Math.max(last.end, n.end);
      continue;
    }
    if (last && n.start < last.end) {
      const shared = Math.min(last.end, n.end) - n.start;
      if (shared > Math.min(last.end - last.start, n.end - n.start) / 2) {
        const weight = (v: HeardNote) => v.loudness * (v.end - v.start);
        if (weight(n) > weight(last)) out[out.length - 1] = { ...n };
        continue;
      }
      last.end = n.start;
    }
    out.push({ ...n });
  }
  return out.filter((n) => n.end - n.start >= SHORTEST);
}

/** How far the whole phrase is from the piano's tuning, -0.5..0.5 semitones. */
export function tuningOf(notes: readonly HeardNote[]): number {
  let x = 0;
  let y = 0;
  for (const n of notes) {
    x += Math.cos(n.note * 2 * Math.PI) * (n.end - n.start);
    y += Math.sin(n.note * 2 * Math.PI) * (n.end - n.start);
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/** Semitones that bring the phrase into the key: the most notes in the scale, and a home to end on. */
export function shiftToKey(notes: readonly { note: number; beats: number }[], key: Key): number {
  const scale: readonly number[] = CHORD_SCALES[key.scale];
  const total = notes.reduce((sum, n) => sum + n.beats, 0);
  let best = 0;
  let bestScore = -Infinity;
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const place = (n: { note: number }) => mod(n.note + shift - key.root, 12);
    let score = -0.01 * Math.abs(shift);
    for (const n of notes) {
      if (scale.includes(place(n))) score += n.beats / total;
      if ([0, scale[2], 7].includes(place(n))) score += (0.25 * n.beats) / total;
    }
    if (place(notes[notes.length - 1]) === 0) score += 0.2;
    if (place(notes[0]) === 0) score += 0.05;
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = shift;
    }
  }
  return best;
}

type Beaten = { note: number; from: number; to: number };

/** Starts and ends in beats, on the grid, with the first note on the first beat. */
export function onTheBeat(notes: readonly HeardNote[], tempo: number, grid: number): Beaten[] {
  const beat = tempo / 60;
  const zero = notes[0].start;
  const at = (seconds: number) => (seconds - zero) * beat;
  const { pace, phase } = findPulse(notes.map((n) => at(n.start) / grid));
  const line = (seconds: number) => Math.round((at(seconds) / grid) * pace - phase);
  const first = line(zero);
  const out: Beaten[] = [];
  for (const n of notes) {
    const from = line(n.start) - first;
    const to = Math.max(from + 1, line(n.end) - first);
    const last = out.at(-1);
    if (last && last.from === from) {
      // Two notes on one line: the longer one stays.
      if (to > last.to) out[out.length - 1] = { note: n.note, from, to };
      continue;
    }
    if (last) last.to = Math.min(last.to, from);
    out.push({ note: n.note, from, to });
  }
  return out.map((n) => ({ note: n.note, from: n.from * grid, to: n.to * grid }));
}

/**
 * How the hummer kept time: a little faster or slower than the clock, and a little before or after
 * it. `lines`: where the notes start, counted in lines of the grid.
 */
function findPulse(lines: readonly number[]): { pace: number; phase: number } {
  let best = { pace: 1, phase: 0 };
  let bestScore = -Infinity;
  // A few notes fit any pace.
  const reach = lines.length < 4 ? 0 : 15;
  for (let percent = -reach; percent <= reach; percent++) {
    const pace = 1 + percent / 100;
    let x = 0;
    let y = 0;
    for (const l of lines) {
      x += Math.cos(l * pace * 2 * Math.PI);
      y += Math.sin(l * pace * 2 * Math.PI);
    }
    const score = Math.hypot(x, y) / lines.length - Math.abs(percent) * 0.012;
    if (score > bestScore) {
      bestScore = score;
      best = { pace, phase: Math.atan2(y, x) / (2 * Math.PI) };
    }
  }
  return best;
}

/** What a chord costs that leaves a beat of the melody out, in beats. */
const START_AWAY = 0.4;
const END_AWAY = 0.5;
const DIMINISHED = 0.3;
/** What it costs more to miss a note that is leaned on. */
const LEANED_ON = 1;

/** Notes on the first beat of a bar and long ones are heard against the chord; others pass by. */
const leanedOn = ({ from, to }: Beaten, meter: number) => from % meter === 0 || to - from > 1;

/** The chords that carry the melody best, moving the way chords like to. */
export function harmonize(
  notes: readonly Beaten[],
  beats: number,
  o: ComposeOptions,
): Song["chords"] {
  const fixed = PROGRESSIONS[o.progression];
  if (fixed)
    return Array.from({ length: Math.ceil(beats / o.meter) }, (_, i) => ({
      beat: i * o.meter,
      degree: fixed[i % fixed.length],
    }));

  const span = o.chordGrid > 0 ? Math.max(1, o.chordGrid) : 1;
  const count = Math.ceil(beats / span);
  const chords = [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const root = chordRoot(d, o);
    const steps = chordSteps(d, o, o.format);
    return { pitches: steps.map((s) => mod(root + s, 12)), dim: steps.includes(6) };
  });
  const cost = (degree: number, i: number) => {
    const { pitches, dim } = chords[degree];
    let sum = dim ? DIMINISHED : 0;
    for (const n of notes) {
      const shared = Math.min(n.to, (i + 1) * span) - Math.max(n.from, i * span);
      if (shared > 0 && !pitches.includes(mod(n.note, 12)))
        sum += shared + (n.from >= i * span && leanedOn(n, o.meter) ? LEANED_ON : 0);
    }
    if (i === 0 && degree !== 0) sum += START_AWAY;
    if (i === count - 1 && degree !== 0) sum += degree === 4 ? END_AWAY / 2 : END_AWAY;
    return sum;
  };
  const move = (from: number, to: number, i: number) => {
    if (from === to) return 0;
    const rank = MOVES[from].indexOf(to);
    const place = (i * span) % o.meter;
    // Chords like to change on the bar, then in the middle of it.
    const when = place === 0 ? 0.3 : place === o.meter / 2 ? 0.6 : 1;
    return when + 0.12 * (rank < 0 ? 5 : rank);
  };
  // The cheapest way through all of it, not just from one chord to the next.
  let costs = chords.map((_, d) => cost(d, 0));
  const cameFrom: number[][] = [];
  for (let i = 1; i < count; i++) {
    const from = chords.map((_, d) =>
      chords.reduce(
        (best, _c, p) => (costs[p] + move(p, d, i) < costs[best] + move(best, d, i) ? p : best),
        d,
      ),
    );
    cameFrom.push(from);
    costs = from.map((p, d) => costs[p] + move(p, d, i) + cost(d, i));
  }
  const path = [costs.indexOf(Math.min(...costs))];
  for (const from of cameFrom.reverse()) path.unshift(from[path[0]]);
  return path
    .map((degree, i) => ({ beat: i * span, degree }))
    .filter((c, i) => i === 0 || c.degree !== path[i - 1]);
}

/** The whole way from what was heard to a song; null when there was nothing to hear. */
export function compose(heard: readonly HeardNote[], o: ComposeOptions): Song | null {
  const voice = oneVoice(heard);
  if (voice.length === 0) return null;
  const off = tuningOf(voice);
  const tuned = voice.map((n) => ({ ...n, note: Math.round(n.note - off) }));
  const beaten = onTheBeat(tuned, o.tempo, o.melodyGrid || FINEST);
  const shift =
    o.key === "move"
      ? shiftToKey(
          beaten.map((n) => ({ note: n.note, beats: n.to - n.from })),
          o,
        )
      : 0;
  const scale = CHORD_SCALES[o.scale];
  const placed = beaten.map((n) => {
    const note = n.note + shift;
    return { ...n, note: o.snap === "off" ? note : nearestScaleNote(note, scale, o.root) };
  });
  const last = Math.max(...placed.map((n) => n.to));
  // Whole bars, and the whole of a fixed progression, so it goes round without a jump.
  const round = o.meter * (PROGRESSIONS[o.progression]?.length ?? 1);
  const beats = Math.ceil(last / round) * round;
  const chords = harmonize(placed, beats, o);
  const notes = placed.map((n): SongNote => {
    let { note } = n;
    const chord = chords.findLast((c) => c.beat <= n.from) ?? chords[0];
    if (o.snap === "chord" || (o.snap === "scale" && leanedOn(n, o.meter))) {
      const { degree } = chord;
      note = nearestScaleNote(note, chordSteps(degree, o, o.format), chordRoot(degree, o));
    }
    return { beat: n.from, beats: n.to - n.from, ...toStep(note, o) };
  });
  return { beats, notes, chords };
}
