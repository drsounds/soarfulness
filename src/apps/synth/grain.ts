import { clamp } from "@/apps/theremin/util";
import type { GrainSettings } from "./settings";

export type Grain = {
  /** Start in the buffer that will be played (already mirrored for reversed grains), seconds. */
  offset: number;
  /** How much of the buffer it plays, seconds. */
  length: number;
  /** How long it sounds, seconds. */
  duration: number;
  rate: number;
  pan: number;
  reversed: boolean;
};

/** Decides one grain. Pure: all chance comes from `random`. */
export function planGrain(
  s: Readonly<GrainSettings>,
  bufferSeconds: number,
  /** Where the read head is, 0..1. */
  head: number,
  /** Played pitch over the sample's own pitch. */
  ratio: number,
  random: () => number,
): Grain {
  const either = () => random() * 2 - 1;
  const rate = clamp(
    (s.synthGrainFollow ? ratio : 1) * 2 ** ((either() * s.synthGrainScatter) / 1200),
    1 / 32,
    32,
  );
  const length = Math.min((clamp(s.synthGrainSize, 5, 1000) / 1000) * rate, bufferSeconds);
  const room = bufferSeconds - length;
  const start = clamp(head + either() * s.synthGrainSpray, 0, 1) * room;
  const reversed = random() < s.synthGrainReverse;
  return {
    offset: reversed ? room - start : start,
    length,
    duration: length / rate,
    rate,
    pan: clamp(either() * s.synthGrainSpread, -1, 1),
    reversed,
  };
}

/** Grains overlap; this keeps the sum about as loud whatever the size and density. */
export function overlapGain(s: Readonly<GrainSettings>): number {
  return 1 / Math.sqrt(Math.max(1, (s.synthGrainSize / 1000) * s.synthGrainDensity));
}

/** Rise and fall of a grain (a Hann window), so it starts and ends in silence. */
export const GRAIN_WINDOW = Float32Array.from(
  { length: 65 },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 64),
);
