import type { ChordOptions, HumInput } from "./ChordPlayer";
import type { Song } from "./song";

/** Another app's say in the chords (apps/hum). It writes this, and ChordsRuntime plays it. */
export const chordsGuest: {
  /** Set by ChordsRuntime: the key, the progression and the beat to join; null without chords. */
  options: Readonly<ChordOptions> | null;
  hum: HumInput | null;
  /** Plays from the next bar on for as long as it is here. */
  song: Song | null;
} = { options: null, hum: null, song: null };
