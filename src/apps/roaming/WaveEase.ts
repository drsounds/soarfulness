// MOVEMENT WAVES → SLOWDOWN CURVES: the wave level (x of the curves) and
// which pair of curves it reads, so the waves can ease down on their own
// schedule after you slow down or stop, like the water around you after
// swimming or treading water, instead of mirroring the speed-up.
//
// - Speeding up: the wave level follows the movement level as before.
// - Slowing down: it glides down with SLOWDOWN TIME (≈ 95 % settled after
//   that many seconds), and the slowdown curves take over.
// - The switch between the two pairs is a 0.6 s smoothstep cross-fade, and
//   switching SLOWDOWN CURVES off glides back the same way, so neither the
//   wave height nor the wave speed ever jumps.

/** Seconds to cross-fade between the speed-up and the slowdown curves. */
export const SLOW_BLEND_TIME = 0.6;
/** Time constant used to catch up when SLOWDOWN CURVES is off. */
const OFF_TAU = 0.15;

export class WaveEase {
  /** The x of the MOVEMENT WAVES curves, 0..1. */
  level = 0;
  /** 0..1, how far the slowdown curves have taken over (before smoothstep). */
  slowMix = 0;

  /**
   * @param movement the movement level right now (RoamingMotion.level)
   * @param slowOn SLOWDOWN CURVES on
   * @param slowTime seconds until the waves have nearly settled
   */
  step(dt: number, movement: number, slowOn: boolean, slowTime: number) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.25);
    const m = Math.min(1, Math.max(0, Number.isFinite(movement) ? movement : 0));
    if (m >= this.level) {
      this.level = m;
    } else {
      const tau = slowOn ? Math.max(0.05, (Number.isFinite(slowTime) ? slowTime : 0) / 3) : OFF_TAU;
      this.level += (m - this.level) * (1 - Math.exp(-dt / tau));
      if (this.level - m < 1e-4) this.level = m;
    }
    const falling = slowOn && this.level > m + 1e-3;
    const k = dt / SLOW_BLEND_TIME;
    this.slowMix = falling ? Math.min(1, this.slowMix + k) : Math.max(0, this.slowMix - k);
  }

  /** The slowdown curves' share of the multiplier, eased (0 = speed-up curves only). */
  get slowWeight(): number {
    const s = this.slowMix;
    return s * s * (3 - 2 * s);
  }

  reset() {
    this.level = 0;
    this.slowMix = 0;
  }
}
