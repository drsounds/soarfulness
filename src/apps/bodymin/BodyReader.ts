// From MediaPipe's pose landmarks to how a body moves. No drawing, no audio, no camera.

/** Image landmarks are 0..1 of the picture, world ones metres from the hips; y grows downwards. */
export type Landmark = { x: number; y: number; z: number; visibility?: number };
export type Pose = {
  image: readonly Landmark[];
  world: readonly Landmark[];
  /** Width of the picture / its height. */
  aspect: number;
};

/** What the body is doing, for the display. */
export const BODY_ACTIVITIES = [
  "still",
  "moving",
  "walking",
  "turned",
  "bending",
  "sitting",
  "lying",
] as const;
export type BodyActivity = (typeof BODY_ACTIVITIES)[number];
export type Posture = "standing" | "bending" | "sitting" | "lying";

export type BodyReading = {
  /** Height of the playing hand: 0 at the feet of a bent body .. 1 stretched above the head. */
  height: number;
  /** How fast the body moves, in its own torso lengths a second. */
  speed: number;
  /** 0 facing the camera, 0.5 side on, 1 with the back to it. */
  away: number;
  posture: Posture;
  walking: boolean;
  /** A foot came down since the last reading. */
  step: boolean;
};

/** MediaPipe's pose landmark order. */
export const POSE_POINTS = 33;
const NOSE = 0;
const SHOULDERS = [11, 12] as const;
const WRISTS = [15, 16] as const;
const HIPS = [23, 24] as const;
const KNEES = [25, 26] as const;
const ANKLES = [27, 28] as const;

const SEEN = 0.5;
/** Ankles are often half hidden by the other leg. */
const FOOT_SEEN = 0.3;

/** The playing hand's range, in torso lengths above the hips. Hanging arms are around 0. */
const LOW = -0.9;
const HIGH = 1.9;

/** Slower than this is the tracking's own shake. */
const SHAKE = 0.25;
/** Faster than this is the tracking finding its feet. */
const FASTEST = 5;
/** A pause between two pictures longer than this starts over. */
const BREAK = 0.5;
/** A new posture counts once it has lasted this long. */
const SETTLE = 0.4;

/** How far a foot moves against the other one to count, in torso lengths. */
const LIFT = 0.07;
const STRIDE = 0.16;
const STEP_GAP = 0.25;
const WALK_GAP = 1.2;

type Point = { x: number; y: number };

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const sees = (p: Landmark | undefined, enough = SEEN) => !!p && (p.visibility ?? 1) >= enough;
/** The model also guesses where a body goes on below the picture; that is no ground to stand on. */
const within = (p: Landmark) => sees(p) && p.y <= 1 && p.y >= 0;
const middle = (p: readonly Landmark[], [a, b]: readonly [number, number]) => ({
  x: (p[a].x + p[b].x) / 2,
  y: (p[a].y + p[b].y) / 2,
  z: (p[a].z + p[b].z) / 2,
});
const length = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const follow = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/** A point that is smoothed a little, and its speed. */
class Tracked {
  speed = 0;
  private at: Point | null = null;

  /** Null when the point isn't seen: it stops, and starts afresh when it is back. */
  move(p: Point | null, dt: number) {
    if (!p || !this.at) {
      this.at = p;
      this.speed = 0;
      return;
    }
    const k = follow(dt, 0.08);
    const dx = (p.x - this.at.x) * k;
    const dy = (p.y - this.at.y) * k;
    this.at = { x: this.at.x + dx, y: this.at.y + dy };
    this.speed = Math.hypot(dx, dy) / dt;
  }
}

/** Finds the swings of one foot against the other, whatever way the body faces. */
class Swing {
  /** How big the swings are, against what counts as one. */
  size = 0;
  private middle: number | null = null;
  private side = 0;

  constructor(private readonly enough: number) {}

  /** True when the feet have swapped places. */
  read(value: number, dt: number): boolean {
    this.middle ??= value;
    this.middle += (value - this.middle) * follow(dt, 1);
    const swing = (value - this.middle) / this.enough;
    this.size = Math.max(Math.abs(swing), this.size * Math.exp(-dt / 0.8));
    if (this.size < 0.5) this.side = 0;
    if (Math.abs(swing) < 1 || Math.sign(swing) === this.side) return false;
    this.side = Math.sign(swing);
    return true;
  }
}

/** Reads one body, picture by picture. */
export class BodyReader {
  private time = -Infinity;
  /** Length of the torso in the picture, in picture heights. */
  private scale = 0;
  private height = 0.3;
  private speed = 0;
  /** Which hand plays: 0 the left one .. 1 the right one. */
  private share = 0.5;
  private facing = { x: 1, z: 0 };
  private posture: Posture = "standing";
  private shown: { posture: Posture; since: number } = { posture: "standing", since: 0 };
  private hands = [new Tracked(), new Tracked()];
  private body = new Tracked();
  private head = new Tracked();
  private lift = new Swing(LIFT);
  private stride = new Swing(STRIDE);
  /** Steps are read from the feet passing each other, not from their lifting. */
  private across = false;
  private steps: number[] = [];

  reset() {
    Object.assign(this, new BodyReader());
  }

  /** Null when there is no body to be sure of. `time` in seconds. */
  read({ image, world, aspect }: Pose, time: number): BodyReading | null {
    if (image.length < POSE_POINTS || world.length < POSE_POINTS) return null;
    if (!SHOULDERS.every((i) => sees(image[i]))) return null;
    if (time - this.time > BREAK) this.reset();
    const first = this.time === -Infinity;
    const dt = first ? 1 / 30 : Math.max(1e-3, time - this.time);
    this.time = time;

    const hips = middle(world, HIPS);
    const shoulders = middle(world, SHOULDERS);
    const torso = Math.max(0.2, length(hips, shoulders));
    // In the picture, a torso leaning towards the camera looks short, so its longest counts.
    const a = middle(image, HIPS);
    const b = middle(image, SHOULDERS);
    const seen = Math.max(0.02, Math.hypot((a.x - b.x) * aspect, a.y - b.y));
    const grown = Math.log(seen / (this.scale || seen)) / dt;
    this.scale = first
      ? seen
      : this.scale + (seen - this.scale) * follow(dt, seen > this.scale ? 0.15 : 2);
    const inPicture = (p: Point): Point => ({
      x: (p.x * aspect) / this.scale,
      y: p.y / this.scale,
    });

    this.readTurn(world, dt);
    this.readHands(image, world, hips, torso, dt, first);
    this.body.move(inPicture(b), dt);
    this.head.move(sees(image[NOSE]) ? relative(world[NOSE], hips, torso) : null, dt);
    const speed =
      Math.max(this.hands[0].speed, this.hands[1].speed) +
      this.body.speed * 0.5 +
      this.head.speed * 0.5 +
      // Coming closer, or going away.
      Math.min(1, Math.max(0, Math.abs(grown) - 0.5));
    this.speed += (Math.min(FASTEST, Math.max(0, speed - SHAKE)) - this.speed) * follow(dt, 0.1);

    this.readPosture(image, world, (hips.y - shoulders.y) / torso, time, first);
    const step = this.readFeet(image, inPicture, time, dt);
    return {
      height: this.height,
      speed: this.speed,
      away: Math.abs(Math.atan2(this.facing.z, this.facing.x)) / Math.PI,
      posture: this.posture,
      walking: this.steps.length >= 2 && time - this.steps[this.steps.length - 1] < WALK_GAP,
      step,
    };
  }

  private readTurn(world: readonly Landmark[], dt: number) {
    // Facing the camera, the left shoulder is to the right in the picture.
    const [left, right] = SHOULDERS;
    const x = world[left].x - world[right].x;
    const z = world[left].z - world[right].z;
    const size = Math.hypot(x, z) || 1;
    const k = follow(dt, 0.2);
    this.facing = {
      x: this.facing.x + (x / size - this.facing.x) * k,
      z: this.facing.z + (z / size - this.facing.z) * k,
    };
  }

  /** The hand that moves the most plays, and at rest the higher one. */
  private readHands(
    image: readonly Landmark[],
    world: readonly Landmark[],
    hips: Point,
    torso: number,
    dt: number,
    first: boolean,
  ) {
    const heights = WRISTS.map((i) => (hips.y - world[i].y) / torso);
    const weights = WRISTS.map((i, n) => {
      const seen = sees(image[i]);
      this.hands[n].move(seen ? relative(world[i], hips, torso) : null, dt);
      return seen ? (0.1 + this.hands[n].speed + Math.max(0, heights[n]) * 0.6) ** 2 : 0;
    });
    const sum = weights[0] + weights[1];
    // Both hands hidden, as with the back turned: the note stays where it was.
    if (sum === 0) return;
    const share = weights[1] / sum;
    this.share += (share - this.share) * (first ? 1 : follow(dt, 0.25));
    const at = heights[0] * (1 - this.share) + heights[1] * this.share;
    const height = clamp01((at - LOW) / (HIGH - LOW));
    this.height += (height - this.height) * (first ? 1 : follow(dt, 0.06));
  }

  private readPosture(
    image: readonly Landmark[],
    world: readonly Landmark[],
    upright: number,
    time: number,
    first: boolean,
  ) {
    const thighs = HIPS.flatMap((hip, n) => {
      const knee = KNEES[n];
      if (!within(image[hip]) || !within(image[knee])) return [];
      return [(world[knee].y - world[hip].y) / (length(world[knee], world[hip]) || 1)];
    });
    // Without legs in the picture there is only the back to go by.
    const thigh = thighs.length ? thighs.reduce((s, v) => s + v, 0) / thighs.length : null;
    const { posture } = this;
    // What it is now is left a little late, so it doesn't flicker on the border.
    const folded = thigh !== null && thigh < (posture === "sitting" ? 0.72 : 0.6);
    const down = upright < (posture === "lying" ? 0.55 : 0.4) && (thigh === null || thigh < 0.6);
    const bent = upright < (posture === "bending" ? 0.85 : 0.75);
    // Somebody walking into the picture from below is only half there.
    const whole = HIPS.every((i) => within(image[i]));
    const now: Posture = !whole
      ? "standing"
      : down
        ? "lying"
        : folded
          ? "sitting"
          : bent
            ? "bending"
            : "standing";
    if (now !== this.shown.posture) this.shown = { posture: now, since: time };
    if (first || time - this.shown.since >= SETTLE) this.posture = this.shown.posture;
  }

  private readFeet(
    image: readonly Landmark[],
    inPicture: (p: Point) => Point,
    time: number,
    dt: number,
  ): boolean {
    const last = this.steps[this.steps.length - 1] ?? -Infinity;
    if (time - last > WALK_GAP) this.steps = [];
    const onFeet = this.posture === "standing" || this.posture === "bending";
    if (!onFeet || !ANKLES.every((i) => sees(image[i], FOOT_SEEN))) return false;
    const [left, right] = ANKLES.map((i) => inPicture(image[i]));
    const lifted = this.lift.read(left.y - right.y, dt);
    const strode = this.stride.read(left.x - right.x, dt);
    // Towards the camera the feet go up and down, across the picture they go past each other. At
    // an angle they do both, and only the clearer one counts, or every step would be two.
    if (this.stride.size > this.lift.size * 1.5) this.across = true;
    else if (this.lift.size > this.stride.size * 1.5) this.across = false;
    const swapped = this.across ? strode : lifted;
    if (!swapped || time - last < STEP_GAP) return false;
    this.steps = [...this.steps, time].slice(-2);
    return true;
  }
}

const relative = (p: Landmark, hips: Point, torso: number): Point => ({
  x: (p.x - hips.x) / torso,
  y: (p.y - hips.y) / torso,
});

/** One word for all of it. */
export function activityOf(r: BodyReading): BodyActivity {
  if (r.walking) return "walking";
  if (r.posture !== "standing") return r.posture;
  if (r.away > 0.6) return "turned";
  return r.speed > 0.4 ? "moving" : "still";
}
