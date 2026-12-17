import { describe, expect, test } from "bun:test";
import { advanceSwingPhase, mirrorSwingPatch, swingPendulumAngles } from "./pendulum";

describe("regular swing pendulum angles", () => {
  test("uses each directional angle at its own end of the swing", () => {
    const forward = swingPendulumAngles(Math.PI / 2, 40, 20, 10, 30);
    expect(forward.forward).toBeCloseTo((40 * Math.PI) / 180);
    expect(forward.right).toBeCloseTo(0);

    const backward = swingPendulumAngles((3 * Math.PI) / 2, 40, 20, 10, 30);
    expect(backward.forward).toBeCloseTo((-20 * Math.PI) / 180);
    expect(backward.right).toBeCloseTo(0);
  });

  test("swings right and left with independent angles", () => {
    const right = swingPendulumAngles(0, 40, 20, 10, 30);
    expect(right.right).toBeCloseTo((30 * Math.PI) / 180);

    const left = swingPendulumAngles(Math.PI, 40, 20, 10, 30);
    expect(left.right).toBeCloseTo((-10 * Math.PI) / 180);
  });

  test("clamps angles and treats non-finite angles as zero", () => {
    expect(swingPendulumAngles(Math.PI / 2, 240, 20, 10, 30).forward).toBeCloseTo(Math.PI);
    expect(swingPendulumAngles(Math.PI / 2, Number.NaN, 20, 10, 30).forward).toBeCloseTo(0);
  });

  test("scales every directional angle with swing intensity", () => {
    expect(swingPendulumAngles(Math.PI / 2, 40, 20, 10, 30, 0.5).forward).toBeCloseTo(
      (20 * Math.PI) / 180,
    );
    expect(swingPendulumAngles(Math.PI / 2, 40, 20, 10, 30, 0).forward).toBeCloseTo(0);
  });
});

describe("per-direction swing pace", () => {
  const step = 0.001;
  const timeForHalf = (fwd: number, back: number, start: number, end: number) => {
    let p = start;
    let steps = 0;
    while (p < end) {
      p = advanceSwingPhase(p, step, fwd, back);
      steps++;
    }
    return steps * step;
  };

  test("pace 1 everywhere matches the old uniform phase", () => {
    expect(advanceSwingPhase(0.3, 0.2, 1, 1)).toBeCloseTo(0.5);
  });

  test("each half of the arc runs at its own pace", () => {
    expect(timeForHalf(2, 1, 0, Math.PI)).toBeCloseTo(Math.PI / 2, 2);
    expect(timeForHalf(2, 0.5, Math.PI, 2 * Math.PI)).toBeCloseTo(2 * Math.PI, 2);
  });

  test("a step crossing a half boundary is split at the boundary", () => {
    // 0.1 left of π at pace 1, then 0.1 more at pace 0.5.
    expect(advanceSwingPhase(Math.PI - 0.1, 0.2, 1, 0.5)).toBeCloseTo(Math.PI + 0.05);
  });

  test("non-finite or zero paces fall back to a safe value", () => {
    expect(advanceSwingPhase(0, 0.1, Number.NaN, 1)).toBeCloseTo(0.1);
    expect(advanceSwingPhase(0, 0.1, 0, 1)).toBeGreaterThan(0);
  });

  test("the side phase drives left and right on its own", () => {
    const a = swingPendulumAngles(0, 40, 40, 10, 30, 1, -Math.PI / 2);
    expect(a.right).toBeCloseTo((-10 * Math.PI) / 180);
  });
});

describe("mirroring opposite directions", () => {
  test("a one-sided patch sets the opposite side", () => {
    expect(mirrorSwingPatch({ swingForwardAngle: 25 }, true)).toEqual({
      swingForwardAngle: 25,
      swingBackwardAngle: 25,
    });
    expect(mirrorSwingPatch({ swingLeftPace: 1.5 }, true)).toEqual({
      swingLeftPace: 1.5,
      swingRightPace: 1.5,
    });
  });

  test("patches with both sides, or mirroring off, pass unchanged", () => {
    const both = { swingForwardAngle: 25, swingBackwardAngle: 10 };
    expect(mirrorSwingPatch(both, true)).toBe(both);
    const one = { swingRightAngle: 5 };
    expect(mirrorSwingPatch(one, false)).toBe(one);
  });
});
