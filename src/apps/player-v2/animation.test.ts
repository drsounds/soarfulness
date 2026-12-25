import { describe, expect, test } from "bun:test";
import {
  BodyAnimator,
  jogPose,
  swimPose,
  swingJogPace,
  targetPose,
  treadPose,
  type AnimInput,
} from "./animation";

const still: AnimInput = {
  dt: 1 / 60,
  speed: 0,
  vSpeed: 0,
  eyeAboveWater: 0.2,
  swinging: false,
  beltOn: true,
};

function settle(a: BodyAnimator, i: AnimInput, seconds: number) {
  let p = a.update(i);
  for (let k = 0; k < seconds * 60; k++) p = a.update(i);
  return p;
}

describe("pose choice", () => {
  test("treads when still in the water, jogs with the belt, swims without", () => {
    expect(targetPose(still)).toBe("tread");
    expect(targetPose({ ...still, speed: 1.5 })).toBe("jog");
    expect(targetPose({ ...still, speed: 1.5, beltOn: false })).toBe("swim");
    expect(targetPose({ ...still, beltOn: false, vSpeed: -1 })).toBe("swim");
    expect(targetPose({ ...still, swinging: true, speed: 9 })).toBe("hang");
    expect(targetPose({ ...still, eyeAboveWater: 30 })).toBe("air");
  });
});

describe("cycles", () => {
  test("treading legs alternate", () => {
    const p = treadPose(0.25);
    expect(p.hip[0].x).not.toBeCloseTo(p.hip[1].x, 2);
  });
  test("breaststroke reaches forward, pulls and kicks, lying prone", () => {
    expect(swimPose(0).shoulder[0].x).toBeGreaterThan(2.5);
    expect(swimPose(0.32).elbow[0]).toBeGreaterThan(1);
    expect(swimPose(0.58).knee[0]).toBeLessThan(-1.5);
    expect(swimPose(0.1).pitch).toBeLessThan(-1);
    expect(swimPose(0.1, 1).pitch).toBeGreaterThan(-0.2);
  });
});

describe("animator", () => {
  test("blends into swimming and back to treading", () => {
    const a = new BodyAnimator();
    settle(a, { ...still, beltOn: false, speed: 1.2 }, 3);
    expect(a.weights.swim).toBeGreaterThan(0.9);
    const p = settle(a, still, 4);
    expect(a.weights.tread).toBeGreaterThan(0.9);
    expect(Math.abs(p.pitch)).toBeLessThan(0.2);
  });
  test("stays finite on junk input", () => {
    const a = new BodyAnimator();
    const p = a.update({ ...still, dt: NaN, speed: Infinity, vSpeed: NaN });
    expect(Number.isFinite(p.pitch)).toBe(true);
    expect(Number.isFinite(p.knee[0])).toBe(true);
  });
});

describe("aqua jogging in the swing", () => {
  const swing: AnimInput = { ...still, swinging: true };
  test("jogs in the harness when swing jog is on, hangs when off", () => {
    expect(targetPose({ ...swing, swingJog: { speed: 1, intensity: 1 } })).toBe("jog");
    expect(targetPose({ ...swing, swingJog: null })).toBe("hang");
    expect(targetPose(swing)).toBe("hang");
  });
  test("intensity scales the stride", () => {
    const big = jogPose(0.25, 2);
    const normal = jogPose(0.25, 1);
    const still0 = jogPose(0.25, 0);
    expect(Math.abs(big.hip[0].x - 0.35)).toBeGreaterThan(Math.abs(normal.hip[0].x - 0.35));
    expect(still0.hip[0].x).toBeCloseTo(still0.hip[1].x, 5);
  });
  test("speed sets the stride rate", () => {
    const hipSwing = (speed: number) => {
      const a = new BodyAnimator();
      const i = { ...swing, swingJog: { speed, intensity: 1 } };
      settle(a, i, 3);
      // Count how often the left hip crosses forward over 4 s.
      let last = a.update(i).hip[0].x;
      let crossings = 0;
      for (let k = 0; k < 240; k++) {
        const x = a.update(i).hip[0].x;
        if ((last - 0.35) * (x - 0.35) < 0) crossings++;
        last = x;
      }
      return crossings;
    };
    expect(hipSwing(0)).toBe(0);
    expect(hipSwing(2)).toBeGreaterThan(hipSwing(1));
  });
});

describe("swing jog pace over the arc", () => {
  test("slows at the bottom and top, full pace mid-arc", () => {
    expect(swingJogPace(0, 0.5, 0)).toBeCloseTo(0.5, 5);
    expect(swingJogPace(1, 0, 0.8)).toBeCloseTo(0.2, 5);
    expect(swingJogPace(0.5, 1, 1)).toBeCloseTo(1, 5);
    expect(swingJogPace(1, 1, 1)).toBe(0);
    expect(swingJogPace(0.2, 0, 0)).toBe(1);
  });
  test("the animator follows the arc", () => {
    const a = new BodyAnimator();
    const jog = { speed: 1, intensity: 1, slowBottom: 0.6, slowTop: 0.9 };
    const i = { ...still, swinging: true, swingJog: jog };
    for (let k = 0; k < 300; k++) a.update({ ...i, swingTilt: 0.5 * Math.cos(k / 30) });
    a.update({ ...i, swingTilt: 0.5 });
    expect(a.swingPace).toBeCloseTo(0.1, 2);
    a.update({ ...i, swingTilt: 0 });
    expect(a.swingPace).toBeCloseTo(0.4, 2);
    a.update({ ...i, swingTilt: 0.25 });
    expect(a.swingPace).toBeCloseTo(1, 2);
  });
});
