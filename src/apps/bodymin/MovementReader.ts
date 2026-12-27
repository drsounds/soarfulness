import type { RoamingMove } from "@/apps/theremin/types";
import type { BodyReading, Posture } from "./BodyReader";

// Plays without a picture: from the steps and movements that Roaming notices, with the phone in a
// pocket or a hand (step sensor), or with its camera.

const STEPPING = new Set(["step", "walking", "running"]);
/** Faster than this nobody walks: what comes in between is the same step told twice. */
const STEP_GAP = 0.24;
/** Steps are counted by one of Roaming's inputs at a time, until it has been quiet this long. */
const SAME_WALK = 1.2;
/** Full intensity, in torso lengths a second like BodyReader's speed. */
const FASTEST = 4;
/** Seconds for the height to follow. */
const RISE = 0.12;

/** The hand height, 0..1, that a movement stands for; null keeps the last one. */
function heightOf({ type, direction, intensity }: RoamingMove): number | null {
  // Leaning (or tilting the phone) bends the note, also while walking.
  const lean = direction === "left" ? -0.2 : direction === "right" ? 0.2 : 0;
  switch (type) {
    case "step":
    case "walking":
    case "running":
      return 0.3 + intensity * 0.35 + lean;
    case "leaning":
      return 0.45 + lean * (0.5 + intensity);
    case "arms_raised":
      return 0.8 + intensity * 0.2;
    case "raising":
      if (direction === "up") return 0.7 + intensity * 0.25;
      if (direction === "down") return 0.1;
      return 0.45 + lean;
    case "jumping":
      return 1;
    case "squatting":
      return 0.15;
    default:
      return null;
  }
}

/** Turns steps and movements into the same reading as a whole body gives. */
export class MovementReader {
  /** What each of Roaming's inputs says is going on. */
  private readonly now = new Map<string, RoamingMove>();
  private height = 0.4;
  private target = 0.4;
  private lastStep = -Infinity;
  private walker: string | null = null;

  reset() {
    this.now.clear();
    this.lastStep = -Infinity;
  }

  /** `moves` are the new ones. Null until Roaming has noticed something. `time` in seconds. */
  read(moves: readonly RoamingMove[], time: number, dt: number): BodyReading | null {
    let step = false;
    for (const move of moves) {
      if (move.source === null) this.reset();
      else {
        this.now.set(move.source, move);
        step = this.steps(move, move.source, time) || step;
      }
    }
    if (this.now.size === 0) return null;
    const lead = [...this.now.values()].reduce((a, b) => (b.intensity > a.intensity ? b : a));
    this.target = heightOf(lead) ?? this.target;
    this.height += (this.target - this.height) * (1 - Math.exp(-dt / RISE));
    const posture: Posture = lead.type === "squatting" ? "bending" : "standing";
    return {
      height: this.height,
      speed: lead.type === "idle" ? 0 : lead.intensity * FASTEST,
      away: 0,
      posture,
      walking: STEPPING.has(lead.type),
      step,
    };
  }

  /** Roaming tells every step, but also when only the pace or the direction changes. */
  private steps(move: RoamingMove, source: string, time: number): boolean {
    if (!STEPPING.has(move.type)) return false;
    const since = time - this.lastStep;
    if (since < STEP_GAP || (source !== this.walker && since < SAME_WALK)) return false;
    this.lastStep = time;
    this.walker = source;
    return true;
  }
}
