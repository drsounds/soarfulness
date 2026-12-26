import type { Vec3 } from "@/apps/theremin/types";

// Reads which finger of a hand plays: index 0, middle 1, ring 2, little 3. A finger plays while it
// is bent.

/** Knuckle, middle joint and tip of each finger (MediaPipe's landmark order). */
const JOINTS = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
] as const;
export const FINGERS = JOINTS.length;

/** Bent this much a finger starts playing, and this little it stops. */
const BENT = 0.42;
const STRAIGHT = 0.3;

/** 0 (straight) .. 1 (folded back on itself). */
export function bendOf(points: readonly Vec3[], finger: number): number {
  const [a, b, c] = JOINTS[finger].map((i) => points[i]);
  const u = [b.x - a.x, b.y - a.y, b.z - a.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const size = Math.hypot(...u) * Math.hypot(...v);
  if (size === 0) return 0;
  const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / size;
  return Math.acos(Math.max(-1, Math.min(1, cos))) / Math.PI;
}

/** All four fingers folded. */
export const isFist = (points: readonly Vec3[]) => JOINTS.every((_, i) => bendOf(points, i) > BENT);

export class FingerReader {
  private readonly bent = new Array<boolean>(FINGERS).fill(false);
  /** Bent fingers, the latest last. */
  private order: number[] = [];

  /** The finger that plays, or null. The latest one bent wins; a closed fist is a rest. */
  read(points: readonly Vec3[]): number | null {
    const started: [number, number][] = [];
    for (let i = 0; i < FINGERS; i++) {
      const bend = bendOf(points, i);
      const now = bend > (this.bent[i] ? STRAIGHT : BENT);
      if (now && !this.bent[i]) started.push([bend, i]);
      if (!now) this.order = this.order.filter((f) => f !== i);
      this.bent[i] = now;
    }
    // Neighbours follow along when a finger bends: the one bent the most is the one meant.
    started.sort((a, b) => a[0] - b[0]);
    this.order.push(...started.map(([, i]) => i));
    return this.order.length === 0 || this.order.length === FINGERS ? null : this.order.at(-1)!;
  }

  /** Every bent finger, the latest last; none in a closed fist. */
  get held(): readonly number[] {
    return this.order.length === FINGERS ? [] : this.order;
  }

  reset() {
    this.bent.fill(false);
    this.order = [];
  }
}
