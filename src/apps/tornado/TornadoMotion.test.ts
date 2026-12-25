import { describe, expect, test } from "bun:test";
import {
  clampLiveRadius,
  dragFinished,
  dragTowardCenter,
  radiusAfterSettingChange,
  TORNADO_DISTANCE_BEYOND_RADIUS,
  tornadoFollowYaw,
  tornadoMaxDistance,
} from "./TornadoMotion";

describe("whirlpool radius", () => {
  test("radius changes move the active orbit on either side of the center", () => {
    expect(radiusAfterSettingChange(50, 50, 100)).toBe(100);
    expect(radiusAfterSettingChange(-30, 50, 100)).toBe(-80);
    expect(radiusAfterSettingChange(30, 50, 20)).toBe(0);
    expect(radiusAfterSettingChange(50, 50, 0)).toBe(0);
  });

  test("a distance set past the radius on the TO CENTER dial is kept", () => {
    const beyond = TORNADO_DISTANCE_BEYOND_RADIUS;
    expect(tornadoMaxDistance(50)).toBe(50 + beyond);
    expect(clampLiveRadius(200, 50)).toBe(200);
    expect(clampLiveRadius(-200, 50)).toBe(-200);
    expect(clampLiveRadius(10_000, 50)).toBe(50 + beyond);
    expect(radiusAfterSettingChange(200, 50, 60)).toBe(210);
  });
});

describe("whirlpool drag", () => {
  test("pulls toward the center at the configured speed without overshooting", () => {
    expect(dragTowardCenter(100, 5, 1)).toBe(95);
    expect(dragTowardCenter(-100, 10, 1)).toBe(-90);
    expect(dragTowardCenter(2, 5, 1)).toBe(0);
    expect(dragTowardCenter(-2, 5, 1)).toBe(-0);
  });

  test("waits for both the center and the minimum duration", () => {
    expect(dragFinished(80, 4, 4)).toBe(false);
    expect(dragFinished(0, 3, 4)).toBe(false);
    expect(dragFinished(0, 4, 4)).toBe(true);
    expect(dragFinished(-0, 5, 4)).toBe(true);
  });
});

describe("whirlpool follow-center yaw", () => {
  // Camera offset from the center is (cos a, sin a) * r, forward is
  // (-sin yaw, 0, -cos yaw): this is the yaw that looks straight at it.
  const yawToCenter = (angle: number, r: number) => {
    const ox = Math.cos(angle) * r;
    const oz = Math.sin(angle) * r;
    return Math.atan2(ox, oz);
  };
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  test("nothing while the whirlpool is not blended in", () => {
    expect(tornadoFollowYaw(1.2, 40, 0.3, 0)).toBe(0);
  });

  test("yaw + follow turn keeps the center ahead all the way round", () => {
    const yawBase = 0.7;
    for (const r of [40, -40]) {
      for (let angle = -6; angle <= 6; angle += 0.37) {
        const total = yawBase + tornadoFollowYaw(angle, r, yawBase, 1);
        expect(wrap(total - yawToCenter(angle, r))).toBeCloseTo(0, 6);
      }
    }
  });

  test("the turn is the shortest way and eases with the blend", () => {
    const full = tornadoFollowYaw(2.5, 30, 0.2, 1);
    expect(Math.abs(full)).toBeLessThanOrEqual(Math.PI);
    expect(tornadoFollowYaw(2.5, 30, 0.2, 0.5)).toBeCloseTo(full / 2, 9);
  });
});
