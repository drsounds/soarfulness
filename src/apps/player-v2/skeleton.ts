import * as THREE from "three";
import { EYE_FRACTION, REFERENCE_HEIGHT, WAIST_FRACTION } from "./bodyPhysics";

// The astral body's pose at the reference height (1.75 m), in metres, in
// the body's own frame: origin at the eyes, +y up, -z forward (the way the
// camera looks), +x to the right. The whole body is scaled by
// height / REFERENCE_HEIGHT. A relaxed, upright treading-water pose that
// also reads as hanging in the swing harness.

const EYE = REFERENCE_HEIGHT * EYE_FRACTION;
/** Standing coordinates (soles at y = 0) → eye space. */
const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y - EYE, z);

export const BODY = {
  headCenter: p(0, 1.6, 0.075),
  headRadius: 0.115,
  neckTop: p(0, 1.52, 0.06),
  neckBottom: p(0, 1.43, 0.04),
  chest: p(0, 1.3, 0.03),
  waist: p(0, REFERENCE_HEIGHT * WAIST_FRACTION, 0.03),
  pelvis: p(0, 0.95, 0.04),
  shoulder: [p(-0.19, 1.43, 0.04), p(0.19, 1.43, 0.04)],
  elbow: [p(-0.3, 1.16, 0.0), p(0.3, 1.16, 0.0)],
  hand: [p(-0.36, 0.92, -0.1), p(0.36, 0.92, -0.1)],
  hip: [p(-0.095, 0.9, 0.04), p(0.095, 0.9, 0.04)],
  knee: [p(-0.11, 0.5, 0.0), p(0.11, 0.5, 0.0)],
  ankle: [p(-0.11, 0.09, 0.05), p(0.11, 0.09, 0.05)],
  toe: [p(-0.12, 0.03, -0.12), p(0.12, 0.03, -0.12)],
  /** The suit: shoulders to crotch, as a box the GLB is fitted into. */
  suitBox: new THREE.Box3(p(-0.2, 0.82, -0.1), p(0.2, 1.48, 0.17)),
  /** Where the suit's two shoulder straps take the harness clips. */
  strapClip: [p(-0.12, 1.47, 0.04), p(0.12, 1.47, 0.04)],
  /** Torso half-widths (x) and half-depths (z) at the waist, for the belt. */
  waistRadius: { x: 0.165, z: 0.125 },
};

/** Eye → soles at the reference height. */
export const EYE_TO_SOLE = EYE;
