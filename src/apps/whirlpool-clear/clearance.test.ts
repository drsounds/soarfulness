import { describe, expect, test } from "bun:test";
import {
  footprintCoversCircle,
  footprintHitsCircle,
  pushDirection,
  pushDistance,
} from "./clearance";

const sq = (x: number, z: number, half: number) => ({
  minX: x - half,
  maxX: x + half,
  minZ: z - half,
  maxZ: z + half,
});

describe("whirlpool clearance", () => {
  test("detects overlap with the circle", () => {
    expect(footprintHitsCircle(sq(5, 0, 1), 0, 0, 10)).toBe(true);
    expect(footprintHitsCircle(sq(20, 0, 1), 0, 0, 10)).toBe(false);
    // Corner just outside the circle.
    expect(footprintHitsCircle(sq(8, 8, 0.5), 0, 0, 10)).toBe(false);
  });

  test("a ground round the whole circle is recognised", () => {
    expect(footprintCoversCircle(sq(0, 0, 500), 0, 0, 60)).toBe(true);
    expect(footprintCoversCircle(sq(5, 0, 2), 0, 0, 60)).toBe(false);
  });

  test("pushes straight away from the center just past the radius", () => {
    const f = sq(5, 0, 1);
    const [dx, dz] = pushDirection(f, 0, 0);
    expect(dx).toBeCloseTo(1);
    expect(dz).toBeCloseTo(0);
    const d = pushDistance(f, 0, 0, 10, dx, dz);
    // Near edge at x = 4 must reach x = 10.
    expect(d).toBeCloseTo(6, 3);
    const moved = { ...f, minX: f.minX + d, maxX: f.maxX + d };
    expect(footprintHitsCircle(moved, 0, 0, 10)).toBe(false);
  });

  test("an object at the center uses the fallback direction", () => {
    const f = sq(0, 0, 2);
    expect(pushDirection(f, 0, 0, [0, 1])).toEqual([0, 1]);
    expect(pushDistance(f, 0, 0, 10, 0, 1)).toBeCloseTo(12, 3);
  });

  test("objects already outside are not moved", () => {
    expect(pushDistance(sq(30, 0, 1), 0, 0, 10, 1, 0)).toBe(0);
  });
});
