import { describe, expect, test } from "bun:test";
import { BodyAnimator, swimPose, targetPose, treadPose, type AnimInput } from "./animation";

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
