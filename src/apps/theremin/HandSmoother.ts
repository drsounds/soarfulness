import type { Vec3 } from "./types";

const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

/**
 * One Euro filter over a whole hand: steady when the hand is still, quick when it moves. Depth is
 * the noisiest thing the camera gives, so it is smoothed harder.
 */
export class HandSmoother {
  private last: Vec3[] | null = null;
  private speed = 0;
  private time = 0;

  reset() {
    this.last = null;
  }

  /** `amount` 0..1; `time` in seconds. */
  apply(points: Vec3[], amount: number, time: number): Vec3[] {
    const dt = time - this.time;
    const last = this.last;
    this.time = time;
    // First sight of the hand, or it was gone for a while: start fresh.
    if (!last || dt <= 0 || dt > 0.4 || amount <= 0) {
      this.speed = 0;
      return (this.last = points);
    }
    let moved = 0;
    for (const i of [0, 5, 8, 17]) {
      moved += Math.hypot(points[i].x - last[i].x, points[i].y - last[i].y) / 4;
    }
    this.speed += alpha(1.5, dt) * (moved / dt - this.speed);
    const cutoff = 14 * (1 - amount) ** 2 + 0.8 + this.speed * 30;
    const xy = alpha(cutoff, dt);
    const z = alpha(cutoff * 0.35, dt);
    return (this.last = points.map((p, i) => ({
      x: last[i].x + xy * (p.x - last[i].x),
      y: last[i].y + xy * (p.y - last[i].y),
      z: last[i].z + z * (p.z - last[i].z),
    })));
  }
}
