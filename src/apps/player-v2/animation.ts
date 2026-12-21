// SPELARE V2 body animation, free of three.js so it can be tested.
//
// Each pose is a set of joint angles (radians) for the jointed astral body
// (AstralBody.ts). Limbs hang straight down (-y) at zero; for a joint group
// with Euler order XYZ the abduction (z) applies first, then the flexion (x):
//  - shoulder/hip x > 0 swings the limb forward (-z), z > 0 moves it out to
//    the side (the sign is mirrored for the left side by the rig);
//  - elbow x > 0 bends the forearm forward, knee x < 0 bends the shin back;
//  - pitch tips the whole body round the eyes: negative = feet back
//    (prone swimming), 0 = upright.
//
// The animator blends five poses by what the bather is doing: treading
// water, aqua jogging (moving with the float belt), swimming breaststroke
// (moving without it), hanging in the swing harness, and a light float in
// the air (other modes).

export type Limb = { x: number; y: number; z: number };
export type BodyPose = {
  pitch: number;
  shoulder: [Limb, Limb];
  elbow: [number, number];
  hip: [Limb, Limb];
  knee: [number, number];
  ankle: [number, number];
};

export type PoseName = "tread" | "jog" | "swim" | "hang" | "air";
export const POSE_NAMES: readonly PoseName[] = ["tread", "jog", "swim", "hang", "air"];

const TAU = Math.PI * 2;
const L = (x: number, y: number, z: number): Limb => ({ x, y, z });

export function zeroPose(): BodyPose {
  return {
    pitch: 0,
    shoulder: [L(0, 0, 0), L(0, 0, 0)],
    elbow: [0, 0],
    hip: [L(0, 0, 0), L(0, 0, 0)],
    knee: [0, 0],
    ankle: [0, 0],
  };
}

/** Cyclic keyframes [phase 0..1, value], smoothstepped between keys. */
function keys(frames: readonly (readonly [number, number])[], p: number): number {
  const ph = ((p % 1) + 1) % 1;
  for (let i = 0; i < frames.length; i++) {
    const [p0, v0] = frames[i];
    const [p1raw, v1] = frames[(i + 1) % frames.length];
    const p1 = i + 1 < frames.length ? p1raw : p1raw + 1;
    let q = ph;
    if (q < p0) q += 1;
    if (q >= p0 && q < p1) {
      const u = (q - p0) / Math.max(1e-6, p1 - p0);
      const s = u * u * (3 - 2 * u);
      return v0 + (v1 - v0) * s;
    }
  }
  return frames[0][1];
}

/**
 * Treading water: upright, arms out under the surface sculling back and
 * forth, legs cycling alternately (eggbeater / bicycle).
 */
export function treadPose(phase: number, effort = 1): BodyPose {
  const a = TAU * phase;
  const e = Math.max(0, Math.min(1.5, effort));
  const pose = zeroPose();
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 0 : Math.PI;
    // Sculling: the hands sweep in and out in a flat figure eight.
    pose.shoulder[s] = L(0.45 + 0.12 * e * Math.sin(2 * a), 0.55 * e * Math.sin(a), 0.75);
    pose.elbow[s] = 0.85 + 0.2 * e * Math.cos(a);
    pose.hip[s] = L(0.75 + 0.4 * e * Math.sin(a + side), 0, 0.28);
    pose.knee[s] = -(1.15 + 0.55 * e * Math.sin(a + side + Math.PI / 2));
    pose.ankle[s] = 0.35 + 0.3 * e * Math.sin(a + side);
  }
  pose.pitch = -0.05;
  return pose;
}

/**
 * Aqua jogging: running in deep water with the belt, arms swinging
 * opposite. `intensity` scales how big the strides and arm swings are
 * (1 = the normal jog, 0 = a still running stance, up to 2.5 = high knees).
 */
export function jogPose(phase: number, intensity = 1): BodyPose {
  const a = TAU * phase;
  const k = Math.max(0, Math.min(2.5, Number.isFinite(intensity) ? intensity : 1));
  const pose = zeroPose();
  for (let s = 0; s < 2; s++) {
    const sh = s === 0 ? 0 : Math.PI;
    const legSwing = Math.sin(a + sh);
    pose.hip[s] = L(0.35 + 0.65 * k * legSwing, 0, 0.08);
    // The knee folds most as the leg comes forward, straightens pushing back.
    pose.knee[s] = -(0.35 + 1.0 * k * Math.max(0, Math.cos(a + sh)));
    pose.ankle[s] = 0.3 + 0.3 * k * legSwing;
    // Arms swing opposite to their leg.
    pose.shoulder[s] = L(-0.6 * k * legSwing, 0, 0.18);
    pose.elbow[s] = 1.45;
  }
  pose.pitch = -0.22;
  return pose;
}

/** Jog cycles per second at swing jog speed 1. */
export const SWING_JOG_BASE_HZ = 1.1;

/**
 * How fast the swing jog runs at this point of the arc (1 = full pace).
 * `u` is how far out the swing is, 0 at the bottom of the arc to 1 at its
 * top (the turning point); `slowBottom`/`slowTop` (0..1) are how much the
 * stride slows down there (1 = stops), fading out towards the middle.
 */
export function swingJogPace(u: number, slowBottom: number, slowTop: number): number {
  const c = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  const x = c(u);
  const smooth = (e0: number, e1: number, v: number) => {
    const t = c((v - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const nearBottom = 1 - smooth(0, 0.5, x);
  const nearTop = smooth(0.5, 1, x);
  return c(1 - c(slowBottom) * nearBottom - c(slowTop) * nearTop);
}

// Breaststroke, one cycle: pull, recover (tuck), kick, glide.
const BR_SHOULDER_X = [
  [0, 2.95],
  [0.32, 1.7],
  [0.48, 2.1],
  [0.7, 2.95],
] as const;
const BR_SHOULDER_Z = [
  [0, 0.15],
  [0.32, 1.15],
  [0.48, 0.25],
  [0.7, 0.15],
] as const;
const BR_ELBOW = [
  [0, 0],
  [0.32, 1.25],
  [0.48, 2.1],
  [0.7, 0],
] as const;
const BR_HIP_X = [
  [0, 0],
  [0.4, 0],
  [0.58, 0.85],
  [0.75, 0.1],
  [0.85, 0],
] as const;
const BR_HIP_Z = [
  [0, 0.04],
  [0.4, 0.1],
  [0.58, 0.35],
  [0.75, 0.55],
  [0.85, 0.04],
] as const;
const BR_KNEE = [
  [0, 0],
  [0.4, -0.15],
  [0.58, -2.1],
  [0.75, -0.2],
  [0.85, 0],
] as const;

/** Breaststroke, prone. `steep` 0..1 tilts the body upright for swimming straight up. */
export function swimPose(phase: number, steep = 0): BodyPose {
  const pose = zeroPose();
  for (let s = 0; s < 2; s++) {
    pose.shoulder[s] = L(keys(BR_SHOULDER_X, phase), 0, keys(BR_SHOULDER_Z, phase));
    pose.elbow[s] = keys(BR_ELBOW, phase);
    pose.hip[s] = L(keys(BR_HIP_X, phase), 0, keys(BR_HIP_Z, phase));
    pose.knee[s] = keys(BR_KNEE, phase);
    pose.ankle[s] = 0.9 - 0.5 * Math.max(0, -pose.knee[s] / 2.1);
  }
  const st = Math.max(0, Math.min(1, steep));
  // The body rises and falls a little with the stroke.
  pose.pitch = -1.35 * (1 - st) + 0.08 * Math.sin(TAU * phase);
  return pose;
}

/** Hanging in the harness: limbs relaxed, legs dangling a little. */
export function hangPose(phase: number): BodyPose {
  const a = TAU * phase;
  const pose = zeroPose();
  for (let s = 0; s < 2; s++) {
    const sh = s === 0 ? 0 : 1.3;
    pose.shoulder[s] = L(0.08 + 0.05 * Math.sin(a + sh), 0, 0.16);
    pose.elbow[s] = 0.25;
    pose.hip[s] = L(0.12 + 0.1 * Math.sin(a + sh), 0, 0.05);
    pose.knee[s] = -(0.2 + 0.12 * Math.sin(a + sh + 0.8));
    pose.ankle[s] = 0.55;
  }
  return pose;
}

/** Floating in the air (flying, noclip...): a loose spread-eagle drift. */
export function airPose(phase: number): BodyPose {
  const a = TAU * phase;
  const pose = zeroPose();
  for (let s = 0; s < 2; s++) {
    const sh = s === 0 ? 0 : 0.9;
    pose.shoulder[s] = L(0.15, 0, 0.6 + 0.08 * Math.sin(a + sh));
    pose.elbow[s] = 0.35;
    pose.hip[s] = L(0.1, 0, 0.18 + 0.05 * Math.sin(a + sh));
    pose.knee[s] = -0.3;
    pose.ankle[s] = 0.5;
  }
  return pose;
}

function addScaled(out: BodyPose, p: BodyPose, w: number) {
  out.pitch += p.pitch * w;
  for (let s = 0; s < 2; s++) {
    out.shoulder[s].x += p.shoulder[s].x * w;
    out.shoulder[s].y += p.shoulder[s].y * w;
    out.shoulder[s].z += p.shoulder[s].z * w;
    out.elbow[s] += p.elbow[s] * w;
    out.hip[s].x += p.hip[s].x * w;
    out.hip[s].y += p.hip[s].y * w;
    out.hip[s].z += p.hip[s].z * w;
    out.knee[s] += p.knee[s] * w;
    out.ankle[s] += p.ankle[s] * w;
  }
}

/** Weighted mix of poses (weights are normalised). */
export function blendPoses(parts: readonly (readonly [BodyPose, number])[]): BodyPose {
  const out = zeroPose();
  let total = 0;
  for (const [, w] of parts) total += Math.max(0, w);
  if (total <= 1e-6) return out;
  for (const [p, w] of parts) if (w > 0) addScaled(out, p, w / total);
  return out;
}

export type AnimInput = {
  dt: number;
  /** Horizontal speed through the world, m/s. */
  speed: number;
  /** Vertical speed, m/s (up positive). */
  vSpeed: number;
  /** Eye height above the water surface (negative = under). */
  eyeAboveWater: number;
  swinging: boolean;
  beltOn: boolean;
  /**
   * Aqua jog in the swing harness instead of hanging still: `speed`
   * multiplies the stride rate (1 = SWING_JOG_BASE_HZ), `intensity` the
   * stride size. Null or absent = hang relaxed.
   */
  swingJog?: {
    speed: number;
    intensity: number;
    /** 0..1 slow-down at the bottom of the arc. */
    slowBottom?: number;
    /** 0..1 slow-down at the top of the arc (the turning points). */
    slowTop?: number;
  } | null;
  /** The swing's tilt from hanging straight down, radians. */
  swingTilt?: number;
};

/** Which pose the bather wants right now (before blending). */
export function targetPose(i: AnimInput): PoseName {
  if (i.swinging) return i.swingJog ? "jog" : "hang";
  // In the water: anywhere from under the surface to just above it.
  const inWater = i.eyeAboveWater < 0.6;
  if (!inWater) return "air";
  const moving = i.speed > 0.35 || (!i.beltOn && Math.abs(i.vSpeed) > 0.45);
  if (!moving) return "tread";
  return i.beltOn ? "jog" : "swim";
}

/**
 * Keeps the cycle phases and the blend weights between frames and turns
 * movement into a pose. Pure state: no three.js.
 */
export class BodyAnimator {
  readonly weights: Record<PoseName, number> = { tread: 1, jog: 0, swim: 0, hang: 0, air: 0 };
  private phase: Record<PoseName, number> = { tread: 0, jog: 0, swim: 0, hang: 0, air: 0 };
  private speed = 0;
  private vSpeed = 0;
  /** Jog stride size, eased so switching swing on/off doesn't snap the legs. */
  private jogIntensity = 1;
  /** Recent peak swing tilt (rad): the arc's top, slowly forgotten. */
  private swingAmp = 0;
  /** Last swing pace factor (for tests and debugging). */
  swingPace = 1;

  update(i: AnimInput): BodyPose {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(i.dt) ? i.dt : 0));
    // Smooth the measured speeds so wave bobbing doesn't flicker poses.
    const k = 1 - Math.exp(-dt / 0.35);
    this.speed += ((Number.isFinite(i.speed) ? i.speed : 0) - this.speed) * k;
    this.vSpeed += ((Number.isFinite(i.vSpeed) ? i.vSpeed : 0) - this.vSpeed) * k;
    const want = targetPose({ ...i, speed: this.speed, vSpeed: this.vSpeed });
    const kb = 1 - Math.exp(-dt / 0.45);
    for (const n of POSE_NAMES) {
      this.weights[n] += ((n === want ? 1 : 0) - this.weights[n]) * kb;
    }
    const sp = Math.min(3, this.speed);
    // In the swing the jog runs at its own set pace and size; elsewhere
    // the stride rate follows how fast the bather moves.
    const sj = i.swinging && i.swingJog ? i.swingJog : null;
    const fin = (v: number, d: number) => (Number.isFinite(v) ? v : d);
    // Where in the arc the swing is: tilt over the recent peak tilt.
    const tilt = Math.abs(fin(i.swingTilt ?? 0, 0));
    this.swingAmp = i.swinging ? Math.max(tilt, this.swingAmp * Math.exp(-dt / 4)) : 0;
    this.swingPace =
      sj && this.swingAmp > 0.03
        ? swingJogPace(tilt / this.swingAmp, fin(sj.slowBottom ?? 0, 0), fin(sj.slowTop ?? 0, 0))
        : 1;
    const jogHz = sj
      ? SWING_JOG_BASE_HZ * Math.max(0, Math.min(5, fin(sj.speed, 1))) * this.swingPace
      : 0.7 + 0.45 * sp;
    const wantIntensity = sj ? Math.max(0, Math.min(2.5, fin(sj.intensity, 1))) : 1;
    this.jogIntensity += (wantIntensity - this.jogIntensity) * kb;
    // Cycle rates (Hz): treading ~1, jogging and stroke rate follow speed.
    this.phase.tread += dt * 0.95;
    this.phase.jog += dt * jogHz;
    this.phase.swim += dt * (0.45 + 0.3 * Math.min(2, sp + Math.abs(this.vSpeed)));
    this.phase.hang += dt * 0.25;
    this.phase.air += dt * 0.2;
    for (const n of POSE_NAMES) this.phase[n] %= 1;
    const steep =
      (Math.abs(this.vSpeed) / Math.max(0.2, Math.abs(this.vSpeed) + this.speed)) *
      (this.vSpeed > 0 ? 1 : 0.4);
    return blendPoses([
      [treadPose(this.phase.tread, 1), this.weights.tread],
      [jogPose(this.phase.jog, this.jogIntensity), this.weights.jog],
      [swimPose(this.phase.swim, steep), this.weights.swim],
      [hangPose(this.phase.hang), this.weights.hang],
      [airPose(this.phase.air), this.weights.air],
    ]);
  }
}
