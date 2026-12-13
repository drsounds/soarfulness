// KORSVÅG (regularCross) buoyancy smoothing.
//
// With KORSVÅG on, the regular sea is two wave trains: the main one
// (2.6 × amp, wavenumber kx along the wave direction) and the cross one
// (1.4 × amp, kz across it), both at the same temporal rate. At a fixed
// point their sum is still one steady rhythm, but its size and timing depend
// on the *spatial* phase gap between the two trains at that point (δ below),
// and that gap changes as soon as the bather moves: drifting a few meters
// swings the heave between 4 × amp swells and near-flat 1.2 × amp stretches,
// and with SPETS (or a VÅGKURVA curve) the two peaked shapes land at
// different times and give two lumpy bumps per period. That's the choppy,
// irregular bobbing KORSVÅG used to cause.
//
// The buoyancy instead rides one merged wave: the two trains' phasors added
// up (amplitude R, phase shift ψ) and applied to the main train's shape, with
// δ eased over CROSS_HEAVE_TAU seconds. Standing still, δ settles and the
// merged wave is exactly the rendered surface (for a sine; very close for
// peaked shapes); moving, R and ψ glide instead of jumping, so the bobbing
// stays one regular rise and fall per wave.

export const CROSS_MAIN_AMP = 2.6;
export const CROSS_CROSS_AMP = 1.4;
export const CROSS_PHASE_OFFSET = 1.1;
/** Seconds the merged wave takes to follow a change in the phase gap. */
export const CROSS_HEAVE_TAU = 1.6;

/**
 * Spatial phase gap between the cross and main trains at a point, in the
 * rotated wave frame (xr along the wave direction, zr across it).
 */
export function crossPhaseGap(xr: number, zr: number, kx: number, kz: number): number {
  return zr * kz + CROSS_PHASE_OFFSET - xr * kx;
}

/**
 * Sum of the main and cross phasors for a phase gap given as a unit vector
 * (cos δ, sin δ): `amp` is the merged amplitude in units of the wave amp
 * (1.2 … 4.0), `shift` the phase (radians) to add to the main train's phase.
 */
export function mergeCrossPhasors(cosD: number, sinD: number): { amp: number; shift: number } {
  const re = CROSS_MAIN_AMP + CROSS_CROSS_AMP * cosD;
  const im = CROSS_CROSS_AMP * sinD;
  return { amp: Math.hypot(re, im), shift: Math.atan2(im, re) };
}

/**
 * The eased phase gap at the bather. Eased as a unit vector so it never
 * spins the long way round when δ wraps past ±π.
 */
export class CrossSeaHeave {
  cos = 1;
  sin = 0;
  private primed = false;

  update(gap: number, dt: number) {
    const c = Math.cos(gap);
    const s = Math.sin(gap);
    if (!this.primed) {
      this.cos = c;
      this.sin = s;
      this.primed = true;
      return;
    }
    const k = 1 - Math.exp(-Math.max(0, dt) / CROSS_HEAVE_TAU);
    let nc = this.cos + (c - this.cos) * k;
    let ns = this.sin + (s - this.sin) * k;
    const len = Math.hypot(nc, ns);
    if (len < 1e-6) {
      nc = c;
      ns = s;
    } else {
      nc /= len;
      ns /= len;
    }
    this.cos = nc;
    this.sin = ns;
  }

  /** Forget the eased gap (KORSVÅG switched on again, a teleport, ...). */
  reset() {
    this.primed = false;
  }
}
