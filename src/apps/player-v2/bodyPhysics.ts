// SPELARE V2 physics, kept free of three.js so it can be tested on its own.
//
// The camera is the astral body's eyes. Everything below works in "eye
// space": y is the eye's height, and the rest of the body hangs below it.
//
//  - With the float belt on, the belt rides PLAYER belt depth under the
//    wave surface and holds the body up by the waist, so the eye floats at
//    eyeAboveWaterWithBelt() above the surface. The host adds that to the
//    wave-following buoyancy spring's target (routes/index.tsx float block),
//    so the waves carry the belt and the belt carries the body.
//  - With the belt off, stepNaturalBuoyancy() replaces that spring: the
//    water lifts the part of the body that is under the surface, gravity
//    pulls the whole of it, and water drag slows it, so a body a little
//    heavier than water slowly sinks, and one a little lighter floats with
//    its face just out. NAV forward while looking up or down swims.

export const GRAVITY = 9.81;
/** A 1.75 m body; every other proportion scales with height / this. */
export const REFERENCE_HEIGHT = 1.75;
/** Eye level as a fraction of body height. */
export const EYE_FRACTION = 0.932;
/** Waist (where the belt sits) as a fraction of body height. */
export const WAIST_FRACTION = 0.6;
/** Top of the head above the eyes, as a fraction of body height. */
const CROWN_FRACTION = 0.068;

export function clampHeight(h: number): number {
  return Number.isFinite(h) ? Math.min(3, Math.max(0.5, h)) : REFERENCE_HEIGHT;
}

/** Metres from the eyes down to the soles. */
export function eyeHeight(height: number): number {
  return clampHeight(height) * EYE_FRACTION;
}

/** Metres from the eyes down to the waist (the belt). */
export function eyeToWaist(height: number): number {
  return clampHeight(height) * (EYE_FRACTION - WAIST_FRACTION);
}

/**
 * How high the eyes float above the water surface while the float belt
 * rides `beltDepth` metres under it. Negative when the belt is worn so deep
 * the head goes under.
 */
export function eyeAboveWaterWithBelt(height: number, beltDepth: number): number {
  const d = Number.isFinite(beltDepth) ? beltDepth : 0;
  return eyeToWaist(height) - d;
}

/** 0..1: how much of the body is under the water surface. */
export function submergedFraction(eyeY: number, surfaceY: number, height: number): number {
  const h = clampHeight(height);
  const top = eyeY + h * CROWN_FRACTION;
  const feet = eyeY - h * EYE_FRACTION;
  return Math.min(1, Math.max(0, (surfaceY - feet) / (top - feet)));
}

export type NaturalBuoyancyState = { y: number; vy: number };

export type NaturalBuoyancyInput = {
  /** Water surface height at the body right now. */
  surfaceY: number;
  /** Lowest the soles can go (the sea bed), or -Infinity. */
  floorY: number;
  /** -1..1 vertical swim (up positive). */
  swim: number;
  height: number;
  /** Net buoyancy fully submerged, relative to weight (0 = hovers). */
  buoyancy: number;
  /** m/s of vertical swimming at full input. */
  swimSpeed: number;
  /** Drag multiplier. */
  drag: number;
};

/**
 * One step of the belt-off body. Semi-implicit Euler with sub-steps so a
 * dropped frame can't throw the body out of the water.
 */
export function stepNaturalBuoyancy(
  state: NaturalBuoyancyState,
  input: NaturalBuoyancyInput,
  dt: number,
): NaturalBuoyancyState {
  let { y, vy } = state;
  if (!Number.isFinite(y)) y = input.surfaceY;
  if (!Number.isFinite(vy)) vy = 0;
  const total = Math.min(0.25, Math.max(0, dt));
  const steps = Math.max(1, Math.ceil(total / (1 / 120)));
  const h = total / steps;
  const b = Number.isFinite(input.buoyancy) ? Math.max(-0.5, Math.min(0.5, input.buoyancy)) : 0;
  const drag = Math.max(0, Number.isFinite(input.drag) ? input.drag : 1);
  const swim = Math.max(-1, Math.min(1, Number.isFinite(input.swim) ? input.swim : 0));
  const swimSpeed = Math.max(0, Number.isFinite(input.swimSpeed) ? input.swimSpeed : 0);
  const feetBelowEye = eyeHeight(input.height);
  for (let i = 0; i < steps; i++) {
    const f = submergedFraction(y, input.surfaceY, input.height);
    // Archimedes: lift on the submerged part, gravity on all of it.
    let a = GRAVITY * ((1 + b) * f - 1);
    // Water drag (linear + quadratic) where the body is in the water, a
    // little air drag elsewhere.
    const wet = Math.max(0.04, f);
    a -= wet * drag * (0.9 * vy + 1.6 * vy * Math.abs(vy));
    // Swimming: kick toward the swim speed, only while in the water.
    if (swim !== 0 && f > 0.05) {
      a += (swim * swimSpeed - vy) * 3 * f;
    }
    vy += a * h;
    y += vy * h;
    // The sea bed.
    if (y - feetBelowEye < input.floorY) {
      y = input.floorY + feetBelowEye;
      if (vy < 0) vy = 0;
    }
  }
  return { y, vy };
}

/**
 * Where the body settles with the belt off in still water: the eye's height
 * above the surface, or null when it sinks (or hovers) instead.
 */
export function naturalFloatEyeAboveWater(height: number, buoyancy: number): number | null {
  if (!(buoyancy > 0)) return null;
  const h = clampHeight(height);
  // (1 + b) * f = 1 → f = 1 / (1 + b) of the body under water.
  const f = 1 / (1 + buoyancy);
  const total = h * (EYE_FRACTION + CROWN_FRACTION);
  const surfaceAboveFeet = f * total;
  return h * EYE_FRACTION - surfaceAboveFeet;
}
