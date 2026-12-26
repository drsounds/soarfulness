import type { Timing } from "./BeatClock";
import type { ChordGesture } from "./handGesture";
import type { ChordFormatId, ChordScaleId, ProgressionId } from "./harmony";

/** What the theremin's own voice sings over the chords. */
export const CHORD_LEADS = ["chord", "scale", "free", "silent"] as const;
export type ChordLead = (typeof CHORD_LEADS)[number];

/** What the height of the pitch hand moves by whole notes of the harmony. */
export const CHORD_HEIGHTS = ["off", "note", "chord"] as const;
export type ChordHeight = (typeof CHORD_HEIGHTS)[number];

export type ChordsSettings = {
  chordsOn: boolean;
  /** 0 = C .. 11 = B */
  chordsRoot: number;
  chordsScale: ChordScaleId;
  chordsFormat: ChordFormatId;
  chordsProgression: ProgressionId;
  chordsGesture: ChordGesture;
  /** Beats per minute. */
  chordsTempo: number;
  /** Beats in a bar. */
  chordsMeter: number;
  /** When a new chord takes effect. */
  chordsTiming: Timing;
  /** When a new place of the hand, or another finger, does. */
  chordsMelodyTiming: Timing;
  /** "note": the theremin's own note. "chord": one note of the chord at a time. */
  chordsHeight: ChordHeight;
  /** "chord" pulls it to the chord's notes, "scale" to the scale, "free" leaves the tuning. */
  chordsLead: ChordLead;
  /** The pitch hand's fingers change single notes of the chord. */
  chordsBends: boolean;
  /** The volume hand's fingers play melodies, and the volume stays full. */
  chordsFingers: boolean;
  /** Each finger plays its own type of riff instead of one long note. */
  chordsRiffs: boolean;
  /** The fewest steps of the scale that riffs, fingers and the top of the chords move, 1..4. */
  chordsGap: number;
  /** 0..1 */
  chordsLevel: number;
  chordsMelodyLevel: number;
};

export const CHORDS_DEFAULTS: ChordsSettings = {
  chordsOn: false,
  // A minor, like the theremin's own scale.
  chordsRoot: 9,
  chordsScale: "minor",
  chordsFormat: "triad",
  chordsProgression: "fitting",
  chordsGesture: "pinch",
  chordsTempo: 80,
  chordsMeter: 4,
  chordsTiming: "beat",
  chordsMelodyTiming: "half",
  chordsHeight: "note",
  chordsLead: "chord",
  chordsBends: true,
  chordsFingers: true,
  chordsRiffs: true,
  chordsGap: 2,
  chordsLevel: 0.5,
  chordsMelodyLevel: 0.8,
};
export const CHORDS_SETTING_KEYS = Object.keys(CHORDS_DEFAULTS) as (keyof ChordsSettings)[];
