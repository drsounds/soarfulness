import type { SoundRig } from "./SoundRig";
import type { Hand, Harmony, InstrumentPose } from "./types";

/**
 * What the theremin is playing right now, for apps that build on it (apps/synth, apps/chords). Written by
 * ThereminRuntime every frame; those apps run after it, so they always see this frame.
 */
export const thereminStage: {
  /** Null while the theremin is off (or has no sound to give). */
  rig: SoundRig | null;
  /** Pitch, glide included, and loudness 0..1. */
  hz: number;
  gain: number;
  /** How much the pitch hand would sound, 0..1, also when the theremin's own voice is silent. */
  reach: number;
  /** The note (MIDI) the pitch hand is at, before it is pulled to a scale. */
  handNote: number;
  hands: readonly Hand[];
  pose: InstrumentPose;
  /** Set by the chords while they are on; the theremin reads it on its next frame. */
  harmony: Harmony | null;
} = {
  rig: null,
  hz: 220,
  gain: 0,
  reach: 0,
  handNote: 60,
  hands: [],
  pose: { x: 0, y: 0, z: -0.5, scale: 1, flipped: false },
  harmony: null,
};
