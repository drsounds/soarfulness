// Air resistance settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

import { defaultAirLayers, type AirLayer } from "./airResistance";

export type AirResistanceSettings = {
  /** LUFTMOTSTÅND: off by default (optional). Only acts above the water. */
  airResistanceOn: boolean;
  /** How much your own motion counts as air against you (1 = real speed). */
  airResistanceStrength: number;
  /** Own speed (m/s) below which moving makes no air rush. */
  airResistanceThreshold: number;
  /** Count climbing and falling too, not only horizontal motion. */
  airResistanceVertical: boolean;
  /** HÖJDVINDAR: extra winds that join in layer by layer as you climb. */
  airResistanceLayersOn: boolean;
  /** Multiplier on every layer's speed. */
  airResistanceLayersStrength: number;
  /** The layers: start height, fade-in ramp, speed, direction, gusts. */
  airResistanceLayers: AirLayer[];
};

export const AIR_RESISTANCE_DEFAULTS: AirResistanceSettings = {
  airResistanceOn: false,
  airResistanceStrength: 1,
  airResistanceThreshold: 3,
  airResistanceVertical: true,
  airResistanceLayersOn: true,
  airResistanceLayersStrength: 1,
  airResistanceLayers: defaultAirLayers(),
};

/** Every key AirResistanceSettings owns, in declaration order (presets, sharing). */
export const AIR_RESISTANCE_SETTING_KEYS = Object.keys(
  AIR_RESISTANCE_DEFAULTS,
) as (keyof AirResistanceSettings)[];
