import type { SoundRig } from "./SoundRig";
import type { Hand } from "./types";

/**
 * What the theremin is playing right now, for apps that build on it (apps/synth). Written by
 * ThereminRuntime every frame; those apps run after it, so they always see this frame.
 */
export const thereminStage: {
  /** Null while the theremin is off (or has no sound to give). */
  rig: SoundRig | null;
  /** Pitch, glide included, and loudness 0..1. */
  hz: number;
  gain: number;
  hands: readonly Hand[];
} = { rig: null, hz: 220, gain: 0, hands: [] };
