// Pure flow maths for STRÖMMAR: no three.js, so it is easy to test. All
// positions are world x/z in metres.

/** A stream: an oriented rectangle whose flow runs along `dir`. */
export type StreamZone = {
  cx: number;
  cz: number;
  /** Unit flow direction (the object's local +X in world x/z). */
  dirX: number;
  dirZ: number;
  /** Half extents along the flow and across it (m). */
  halfLen: number;
  halfWid: number;
};

/** A whirlpool: a centre and the radius of its throat. */
export type WhirlpoolZone = {
  cx: number;
  cz: number;
  radius: number;
};

export type WhirlpoolParams = {
  /** Pull strength multiplier (1 = 100 %). */
  pull: number;
  /** Reach as a multiple of the whirlpool's own radius. */
  reach: number;
  /** +1 swirls clockwise, -1 counter-clockwise (same sense as the tornado). */
  spin: number;
};

/** Inward speed (m/s) at the very edge of a whirlpool's throat at pull 1. */
export const WHIRLPOOL_PULL_SPEED = 10;
/** Swirl speed relative to the inward speed. */
export const WHIRLPOOL_SWIRL_RATIO = 0.6;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Default reach (m) of a stream beyond its own bounds. */
export const DEFAULT_STREAM_REACH = 40;

/** Distance (m) from (x, z) to the stream's rectangle: 0 anywhere inside it. */
export function streamDistance(s: StreamZone, x: number, z: number): number {
  const rx = x - s.cx;
  const rz = z - s.cz;
  const along = rx * s.dirX + rz * s.dirZ;
  const across = -rx * s.dirZ + rz * s.dirX;
  return Math.hypot(
    Math.max(0, Math.abs(along) - s.halfLen),
    Math.max(0, Math.abs(across) - s.halfWid),
  );
}

/**
 * How strongly a stream acts on (x, z): 1 anywhere inside its bounds, then
 * easing to 0 over `reach` metres outside them, so the current also pulls
 * (more weakly) on anyone near it.
 */
export function streamWeight(
  s: StreamZone,
  x: number,
  z: number,
  reach: number = DEFAULT_STREAM_REACH,
): number {
  if (s.halfLen <= 0 || s.halfWid <= 0) return 0;
  const d = streamDistance(s, x, z);
  if (d <= 0) return 1;
  if (reach <= 0) return 0;
  const f = clamp01(1 - d / reach);
  return f * f;
}

export type StreamSample = {
  /** Flow direction at the point (a vector of length <= 1). */
  dirX: number;
  dirZ: number;
  /** 0..1: how much stream there is here. */
  weight: number;
};

/**
 * The flow at a point. Every stream within reach contributes, weighted by how
 * close it is, so the direction turns smoothly from one arrow to the next and
 * a row of arrows forms a path. `weight` is the combined strength: 1 inside a
 * stream, less the further away. Two copies of the same stream do not run
 * twice as fast, and opposing streams fade to still water where they cancel.
 */
export function sampleStreams(
  streams: readonly StreamZone[],
  x: number,
  z: number,
  reach: number = DEFAULT_STREAM_REACH,
): StreamSample {
  let sx = 0;
  let sz = 0;
  let sw = 0;
  let strongest = 0;
  for (const s of streams) {
    const w = streamWeight(s, x, z, reach);
    if (w <= 0) continue;
    sx += s.dirX * w;
    sz += s.dirZ * w;
    sw += w;
    if (w > strongest) strongest = w;
  }
  if (sw <= 0) return { dirX: 0, dirZ: 0, weight: 0 };
  const len = Math.hypot(sx, sz);
  // Keep the blended direction at unit length (no slow-down in a bend) unless
  // the pieces really oppose each other.
  const agreement = smoothstep(0, 0.3, len / sw);
  const k = len > 1e-9 ? agreement / len : 0;
  return { dirX: sx * k, dirZ: sz * k, weight: strongest };
}

/** The whirlpool nearest (x, z) by distance to its centre, or null. */
export function nearestWhirlpool(
  whirlpools: readonly WhirlpoolZone[],
  x: number,
  z: number,
): { index: number; dist: number } | null {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < whirlpools.length; i++) {
    const d = Math.hypot(x - whirlpools[i].cx, z - whirlpools[i].cz);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best < 0 ? null : { index: best, dist: bestD };
}

/** The reach (m) of a whirlpool: how far out you start to feel it. */
export function whirlpoolReach(w: WhirlpoolZone, p: Pick<WhirlpoolParams, "reach">) {
  return w.radius * Math.max(1, p.reach);
}

/** 0 at the edge of the reach, rising to 1 at the centre (eased in). */
export function whirlpoolProximity(
  w: WhirlpoolZone,
  dist: number,
  p: Pick<WhirlpoolParams, "reach">,
) {
  const r = whirlpoolReach(w, p);
  if (r <= 0) return 0;
  const f = clamp01(1 - dist / r);
  return f * f;
}

/**
 * The whirlpool's push on a point as a velocity (m/s): inward plus a swirl
 * round the centre, both growing as the point gets closer.
 */
export function whirlpoolVelocity(
  w: WhirlpoolZone,
  x: number,
  z: number,
  p: WhirlpoolParams,
): { vx: number; vz: number; proximity: number } {
  const rx = w.cx - x;
  const rz = w.cz - z;
  const dist = Math.hypot(rx, rz);
  const proximity = whirlpoolProximity(w, dist, p);
  if (proximity <= 0 || dist < 1e-4) return { vx: 0, vz: 0, proximity };
  const inX = rx / dist;
  const inZ = rz / dist;
  // Tangent for a clockwise turn seen from above (+x right, +z towards the
  // viewer): the inward vector turned a quarter-turn.
  const tanX = -inZ * p.spin;
  const tanZ = inX * p.spin;
  const speed = WHIRLPOOL_PULL_SPEED * Math.max(0, p.pull) * proximity;
  return {
    vx: inX * speed + tanX * speed * WHIRLPOOL_SWIRL_RATIO,
    vz: inZ * speed + tanZ * speed * WHIRLPOOL_SWIRL_RATIO,
    proximity,
  };
}

/** The camera yaw that looks along (dirX, dirZ): forward is (-sin yaw, -cos yaw). */
export function yawForDirection(dirX: number, dirZ: number): number {
  return Math.atan2(-dirX, -dirZ);
}

/**
 * Turns `yaw` towards the flow direction by the shortest way, easing with time
 * constant `tau` seconds. `strength` (0..1, the flow's length) scales the
 * turn, so a weak or cancelled current does not drag the view round.
 */
export function easeYawToward(
  yaw: number,
  dirX: number,
  dirZ: number,
  dt: number,
  tau = 0.8,
  strength = 1,
): number {
  if (dt <= 0 || Math.hypot(dirX, dirZ) < 1e-6) return yaw;
  let d = yawForDirection(dirX, dirZ) - yaw;
  d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return yaw + d * (1 - Math.exp(-dt / Math.max(0.05, tau))) * Math.max(0, Math.min(1, strength));
}
