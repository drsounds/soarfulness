import { describe, expect, test } from "bun:test";
import { raytracedUnderwaterFogDensity } from "./underwaterFog";

describe("raytraced underwater fog", () => {
  test("adds a subtle fog when raytracing is active underwater", () => {
    expect(raytracedUnderwaterFogDensity(0, 1, 1)).toBeCloseTo(0.001);
    expect(raytracedUnderwaterFogDensity(0, 0.5, 1)).toBeCloseTo(0.0005);
  });

  test("preserves turbidity fog and disables it above water", () => {
    expect(raytracedUnderwaterFogDensity(0.4, 1, 0)).toBeCloseTo(0.02);
    expect(raytracedUnderwaterFogDensity(0.4, 0, 1)).toBe(0);
  });

  test("clamps blend values and ignores negative turbidity", () => {
    expect(raytracedUnderwaterFogDensity(-1, 2, 2)).toBeCloseTo(0.001);
  });
});
