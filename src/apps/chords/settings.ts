import type { ChordGesture } from "./handGesture";
import type { ChordFormatId, ChordScaleId, ProgressionId } from "./harmony";

/** What the theremin's own voice sings over the chords. */
export const CHORD_LEADS = ["chord", "scale", "free", "silent"] as const;
export type ChordLead = (typeof CHORD_LEADS)[number];

export type ChordsSettings = {
  chordsOn: boolean;
  /** 0 = C .. 11 = B */
  chordsRoot: number;
  chordsScale: ChordScaleId;
  chordsFormat: ChordFormatId;
  chordsProgression: ProgressionId;
  chordsGesture: ChordGesture;
  /** "chord" pulls it to the chord's notes, "scale" to the scale, "free" leaves the tuning. */
  chordsLead: ChordLead;
  /** The volume hand's fingers play melodies, and the volume stays full. */
  chordsFingers: boolean;
  /** A held finger goes on with a riff instead of one long note. */
  chordsRiffs: boolean;
  /** Beats per minute. */
  chordsTempo: number;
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
  chordsLead: "chord",
  chordsFingers: true,
  chordsRiffs: true,
  chordsTempo: 80,
  chordsLevel: 0.5,
  chordsMelodyLevel: 0.8,
};
export const CHORDS_SETTING_KEYS = Object.keys(CHORDS_DEFAULTS) as (keyof ChordsSettings)[];
