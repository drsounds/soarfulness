// WaveShape settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

/**
 * One breakpoint of the VÅGKURVA curve. `x` is the share of one wave period
 * (0..1, how far a fixed point on the water is through its rise and fall),
 * `y` the height there (-1..1, ±1 = the crest/trough of a plain sine), and
 * `c` the bend of the segment that leaves this point (-1..1, 0 = straight;
 * only used by the "curve" interpolation).
 */
export type WaveShapePoint = { x: number; y: number; c: number };

/**
 * How the points are joined. "smooth" = rounded through every point with no
 * overshoot (gentle buoyancy, no kinks); "curve" = straight or bent segments
 * with corners at the points, like a synth's envelope/LFO editor.
 */
export type WaveShapeInterp = "smooth" | "curve";
export const WAVE_SHAPE_INTERPS: WaveShapeInterp[] = ["smooth", "curve"];

export type WaveShapeSettings = {
  // VÅGKURVA: replaces the shape (not the size or speed) of the regular and
  // spread waves with the drawn curve, in the rendered water and in the
  // camera's buoyancy alike. Off = the usual SPETS-shaped sine.
  waveShapeOn: boolean;
  waveShapePoints: WaveShapePoint[];
  waveShapeInterp: WaveShapeInterp;
};

/** A plain sine: what the waves look like with VÅGKURVA off and SPETS at 1. */
export const WAVE_SHAPE_SINE: WaveShapePoint[] = [
  { x: 0, y: 0, c: 0 },
  { x: 0.25, y: 1, c: 0 },
  { x: 0.5, y: 0, c: 0 },
  { x: 0.75, y: -1, c: 0 },
];

export const WAVE_SHAPE_DEFAULTS: WaveShapeSettings = {
  waveShapeOn: false,
  waveShapePoints: WAVE_SHAPE_SINE,
  waveShapeInterp: "smooth",
};

/** Every key WaveShapeSettings owns, in declaration order (presets, sharing). */
export const WAVE_SHAPE_SETTING_KEYS = Object.keys(
  WAVE_SHAPE_DEFAULTS,
) as (keyof WaveShapeSettings)[];
