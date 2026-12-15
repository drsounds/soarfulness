import { describe, expect, test } from "bun:test";
import {
  clampLiveRadius,
  dragFinished,
  dragTowardCenter,
  radiusAfterSettingChange,
  TORNADO_DISTANCE_BEYOND_RADIUS,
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
