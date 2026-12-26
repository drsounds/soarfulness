import { describe, expect, test } from "bun:test";
import { activityOf, BodyReader, type BodyReading, type Landmark } from "./BodyReader";
import { BodyVoice, type BodyOptions } from "./BodyVoice";

const FPS = 30;
const OPTIONS: BodyOptions = { sensitivity: 0.5, still: 0.2, turn: true, posture: true };

type V = [x: number, y: number, z: number];
/** A person in metres, hips at the origin, y up, facing the camera. Hands as heights and sides. */
type Figure = {
  left?: V;
  right?: V;
  /** Height of each foot over the floor, and how far ahead it is. */
  feet?: [lift: number, ahead: number][];
  seated?: boolean;
  /** Degrees. */
  turn?: number;
  lean?: number;
  /** Place across the picture, metres. */
  at?: number;
  hidden?: number[];
};

const TORSO = 0.5;

/** The figure as MediaPipe would report it, seen from 3 m by a level camera. */
function pose(f: Figure) {
  const lean = ((f.lean ?? 0) * Math.PI) / 180;
  const turn = ((f.turn ?? 0) * Math.PI) / 180;
  const body: V[] = Array.from({ length: 33 }, () => [0, 0.7, 0]);
  const upper = (x: number, y: number): V => [x, y * Math.cos(lean), -y * Math.sin(lean)];
  body[0] = upper(0, 0.75);
  body[11] = upper(0.18, TORSO);
  body[12] = upper(-0.18, TORSO);
  body[15] = f.left ?? [0.25, -0.05, 0];
  body[16] = f.right ?? [-0.25, -0.05, 0];
  [0, 1].forEach((n) => {
    const side = n ? -0.1 : 0.1;
    const [lift, ahead] = f.feet?.[n] ?? [0, 0];
    body[23 + n] = [side, 0, 0];
    body[25 + n] = f.seated ? [side, -0.05, -0.42] : [side, -0.42, -ahead / 2];
    body[27 + n] = f.seated ? [side, -0.47, -0.42] : [side, -0.85 + lift, -ahead];
  });
  const world: Landmark[] = body.map(([x, y, z], i) => ({
    x: x * Math.cos(turn) - z * Math.sin(turn),
    y: -y,
    z: x * Math.sin(turn) + z * Math.cos(turn),
    visibility: f.hidden?.includes(i) ? 0.1 : 0.95,
  }));
  const aspect = 16 / 9;
  const image = world.map((p) => ({
    ...p,
    x: 0.5 + (p.x + (f.at ?? 0)) / (3 + p.z) / aspect,
    y: 0.45 + p.y / (3 + p.z),
  }));
  return { image, world, aspect };
}

/** Plays `seconds` of a moving figure and returns every reading. */
function watch(reader: BodyReader, seconds: number, figure: (t: number) => Figure, from = 0) {
  const out: BodyReading[] = [];
  for (let i = 0; i < seconds * FPS; i++) {
    const t = i / FPS;
    out.push(reader.read(pose(figure(t)), from + t)!);
  }
  return out;
}
const last = <T>(list: T[]) => list[list.length - 1];
const see = (figure: Figure) => last(watch(new BodyReader(), 1.5, () => figure));
const steps = (list: BodyReading[]) => list.filter((r) => r.step).length;

describe("reading a body", () => {
  test("a still body is still, and nobody is nobody", () => {
    const r = see({});
    expect(r.speed).toBeLessThan(0.05);
    expect(activityOf(r)).toBe("still");
    expect(steps(watch(new BodyReader(), 3, () => ({})))).toBe(0);
    expect(new BodyReader().read({ image: [], world: [], aspect: 1 }, 0)).toBeNull();
    expect(new BodyReader().read(pose({ hidden: [11, 12] }), 0)).toBeNull();
  });

  test("a raised hand is higher, a hand at the floor lower", () => {
    const hanging = see({}).height;
    const raised = see({ right: [-0.2, 0.95, 0] }).height;
    const floor = see({ lean: 70, right: [-0.1, -0.4, -0.5], left: [0.1, -0.35, -0.5] }).height;
    expect(raised).toBeGreaterThan(0.75);
    expect(hanging).toBeLessThan(0.4);
    expect(floor).toBeLessThan(hanging);
  });

  test("the hand that wipes plays, not the one that rests higher up", () => {
    const wiping = watch(new BodyReader(), 3, (t) => ({
      left: [0.2, 0.45, 0],
      right: [-0.3 + 0.25 * Math.sin(t * 9), 0.1, -0.3],
    }));
    const wiper = see({ left: [0.25, 0.1, 0], right: [-0.3, 0.1, -0.3] }).height;
    const resting = see({ left: [0.2, 0.45, 0], right: [-0.3, 0.45, 0] }).height;
    const mean = wiping.slice(30).reduce((s, r) => s + r.height, 0) / (wiping.length - 30);
    expect(Math.abs(mean - wiper)).toBeLessThan(Math.abs(mean - resting));
    expect(last(wiping).speed).toBeGreaterThan(1);
    expect(activityOf(last(wiping))).toBe("moving");
  });

  test("a hidden hand doesn't play, and with both hidden the note stays", () => {
    const reader = new BodyReader();
    const up = last(watch(reader, 1, () => ({ right: [-0.2, 0.9, 0] }))).height;
    const gone = last(watch(reader, 1, () => ({ hidden: [15, 16] }), 1));
    expect(gone.height).toBeCloseTo(up, 5);
  });

  test("sitting, bending and lying down", () => {
    expect(see({ seated: true }).posture).toBe("sitting");
    expect(see({ lean: 55 }).posture).toBe("bending");
    expect(see({ lean: 88, seated: true }).posture).toBe("lying");
    expect(see({ lean: 10 }).posture).toBe("standing");
    // Behind a table there is no telling.
    expect(see({ seated: true, hidden: [25, 26, 27, 28] }).posture).toBe("standing");
  });

  test("a moment's wrong posture is passed over", () => {
    const reader = new BodyReader();
    watch(reader, 1, () => ({}));
    expect(last(watch(reader, 0.2, () => ({ seated: true }), 1)).posture).toBe("standing");
    expect(last(watch(reader, 0.8, () => ({ seated: true }), 1.2)).posture).toBe("sitting");
  });

  test("turning around", () => {
    expect(see({ turn: 0 }).away).toBeLessThan(0.05);
    expect(see({ turn: 90 }).away).toBeCloseTo(0.5, 1);
    expect(see({ turn: -90 }).away).toBeCloseTo(0.5, 1);
    expect(see({ turn: 180 }).away).toBeGreaterThan(0.95);
    expect(activityOf(see({ turn: 180 }))).toBe("turned");
  });
});

describe("walking", () => {
  /** Two steps a second: one foot swings forward in the air while the other stands. */
  const stride = (t: number): Figure["feet"] => {
    const swing = Math.sin(t * Math.PI * 2);
    return [
      [Math.max(0, Math.cos(t * Math.PI * 2)) * 0.12, swing * 0.3],
      [Math.max(0, -Math.cos(t * Math.PI * 2)) * 0.12, -swing * 0.3],
    ];
  };
  for (const turn of [0, 45, 90, 180])
    test(`seen from ${turn}°, every step counts once`, () => {
      const list = watch(new BodyReader(), 6, (t) => ({
        feet: stride(t),
        turn,
        at: turn === 90 ? t * 0.3 - 1 : 0,
      }));
      expect(steps(list)).toBeGreaterThanOrEqual(10);
      expect(steps(list)).toBeLessThanOrEqual(13);
      expect(activityOf(last(list))).toBe("walking");
    });

  test("stops when the feet do, and doesn't count a seated body's feet", () => {
    const reader = new BodyReader();
    watch(reader, 3, (t) => ({ feet: stride(t) }));
    expect(last(watch(reader, 2, () => ({}), 3)).walking).toBe(false);
    const seated = watch(new BodyReader(), 3, () => ({ seated: true }));
    expect(steps(seated)).toBe(0);
  });
});

describe("the body's voice", () => {
  const reading: BodyReading = {
    height: 0.5,
    speed: 0,
    away: 0,
    posture: "standing",
    walking: false,
    step: false,
  };
  const play = (r: BodyReading | null, seconds: number, voice = new BodyVoice(), from = 0) => {
    let lead = voice.lead(r, from, 1 / 60, OPTIONS);
    for (let i = 1; i < seconds * 60; i++) lead = voice.lead(r, from + i / 60, 1 / 60, OPTIONS);
    return lead;
  };

  test("moving is louder than still, and an empty room is silent", () => {
    expect(play(reading, 4).volume).toBeCloseTo(0.2, 2);
    expect(play({ ...reading, speed: 3 }, 4).volume).toBeGreaterThan(0.8);
    const voice = new BodyVoice();
    play({ ...reading, speed: 3 }, 2, voice);
    expect(play(null, 0.3, voice, 2).volume).toBeGreaterThan(0.8);
    expect(play(null, 12, voice, 2.3).volume).toBe(0);
  });

  test("sitting is an octave down, and the back sounds darker", () => {
    expect(play(reading, 1).shift).toBe(0);
    expect(play({ ...reading, posture: "sitting" }, 1).shift).toBe(-12);
    expect(play({ ...reading, away: 1 }, 1).muffled).toBe(1);
    const plain = { ...OPTIONS, turn: false, posture: false };
    const lead = new BodyVoice().lead({ ...reading, posture: "lying", away: 1 }, 0, 0.1, plain);
    expect([lead.shift, lead.muffled]).toEqual([0, 0]);
  });

  test("steps walk through the notes, and start over after a rest", () => {
    const voice = new BodyVoice();
    const aMinor = { root: 9, steps: [0, 3, 7] };
    const walk = [0, 1, 2, 3].map((t) => voice.step(t, aMinor));
    expect(walk).toEqual([57, 64, 60, 69]);
    expect(voice.lifts(3.1)).toBe(false);
    expect(voice.lifts(3.4)).toBe(true);
    expect(voice.step(10, aMinor)).toBe(57);
    const chromatic = { root: 0, steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
    expect([20, 21].map((t) => voice.step(t, chromatic))).toEqual([48, 55]);
  });
});
