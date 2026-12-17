const degToRad = (degrees: number) => (degrees * Math.PI) / 180;

function boundedAngle(angle: number): number {
  return Number.isFinite(angle) ? Math.max(0, Math.min(180, angle)) : 0;
}

function scaledAngle(angle: number, intensity: number): number {
  const scale = Number.isFinite(intensity) ? Math.max(0, intensity) : 0;
  return degToRad(Math.min(180, boundedAngle(angle) * scale));
}

/**
 * The swing's directional angles. `phase` drives forward (sin > 0) and back
 * (sin < 0); `sidePhase` drives right (sin > 0) and left (sin < 0). With no
 * side phase given it runs a quarter turn ahead of `phase`, so the side
 * motion is cos(phase) as before per-direction pace existed.
 */
export function swingPendulumAngles(
  phase: number,
  forwardAngle: number,
  backwardAngle: number,
  leftAngle: number,
  rightAngle: number,
  intensity = 1,
  sidePhase = phase + Math.PI / 2,
) {
  const forwardMotion = Math.sin(phase);
  const sideMotion = Math.sin(sidePhase);
  const forwardMagnitude =
    Math.abs(forwardMotion) *
    scaledAngle(forwardMotion >= 0 ? forwardAngle : backwardAngle, intensity);
  const sideMagnitude =
    Math.abs(sideMotion) * scaledAngle(sideMotion >= 0 ? rightAngle : leftAngle, intensity);
  return {
    forward: forwardMotion < 0 ? -forwardMagnitude : forwardMagnitude,
    right: sideMotion < 0 ? -sideMagnitude : sideMagnitude,
  };
}

/** A pace multiplier that can't stall or run away (typed values included). */
export function safeSwingPace(pace: number): number {
  return Number.isFinite(pace) ? Math.max(0.05, Math.min(60, pace)) : 1;
}

/**
 * Advances a swing phase by `dPhase` (the base step at pace 1), moving at
 * `positivePace` through the half where sin(phase) >= 0 and `negativePace`
 * through the other half. A step that crosses a half boundary is split there,
 * so a very fast half never leaks its pace into the slow one.
 */
export function advanceSwingPhase(
  phase: number,
  dPhase: number,
  positivePace: number,
  negativePace: number,
): number {
  const p0 = Number.isFinite(phase) ? phase : 0;
  if (!Number.isFinite(dPhase) || dPhase === 0) return p0;
  const pos = safeSwingPace(positivePace);
  const neg = safeSwingPace(negativePace);
  const dir = dPhase > 0 ? 1 : -1;
  let p = p0;
  let k = Math.floor(p / Math.PI);
  let remaining = Math.abs(dPhase);
  for (let i = 0; i < 16 && remaining > 0; i++) {
    const pace = ((k % 2) + 2) % 2 === 0 ? pos : neg;
    const boundary = dir > 0 ? (k + 1) * Math.PI : k * Math.PI;
    const need = Math.abs(boundary - p) / pace;
    if (need >= remaining) {
      p += dir * remaining * pace;
      remaining = 0;
    } else {
      p = boundary;
      remaining -= need;
      k += dir;
    }
  }
  return p;
}

/** Opposite-direction setting pairs that SPEGLA keeps in step. */
export const SWING_MIRROR_PAIRS = [
  ["swingForwardAngle", "swingBackwardAngle"],
  ["swingLeftAngle", "swingRightAngle"],
  ["swingForwardPace", "swingBackwardPace"],
  ["swingLeftPace", "swingRightPace"],
] as const;

type MirrorKey = (typeof SWING_MIRROR_PAIRS)[number][number];

/**
 * With mirroring on, a patch that sets only one side of an opposite pair
 * (a voice command, a shortcut) also sets the other side. Patches that carry
 * both sides (presets, shared links) are left as they are.
 */
export function mirrorSwingPatch<T extends Partial<Record<MirrorKey, number>>>(
  patch: T,
  mirrorOn: boolean,
): T {
  if (!mirrorOn) return patch;
  let out = patch;
  for (const [a, b] of SWING_MIRROR_PAIRS) {
    const hasA = patch[a] !== undefined;
    const hasB = patch[b] !== undefined;
    if (hasA === hasB) continue;
    if (out === patch) out = { ...patch };
    if (hasA) out[b] = patch[a] as T[typeof b];
    else out[a] = patch[b] as T[typeof a];
  }
  return out;
}
