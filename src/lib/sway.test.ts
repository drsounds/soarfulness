import { describe, expect, test } from "bun:test";
import { swayHeaveNorm } from "./sway";

describe("swayHeaveNorm", () => {
  test("responds strongly to the wave height", () => {
    expect(swayHeaveNorm(1, 1)).toBeCloseTo(Math.tanh(1 / 1.1), 6);
    expect(swayHeaveNorm(1, 1)).toBeGreaterThan(0.7);
    expect(swayHeaveNorm(-1, 1)).toBeCloseTo(-swayHeaveNorm(1, 1), 6);
  });

  test("returns zero when there is no wave amplitude", () => {
    expect(swayHeaveNorm(1, 0)).toBe(0);
    expect(swayHeaveNorm(1, 0.0001)).toBe(0);
  });
});
