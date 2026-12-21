import { describe, expect, test } from "bun:test";
import {
  eyeAboveWaterWithBelt,
  naturalFloatEyeAboveWater,
  stepNaturalBuoyancy,
  submergedFraction,
  type NaturalBuoyancyInput,
} from "./bodyPhysics";

const base: NaturalBuoyancyInput = {
  surfaceY: 0,
  floorY: -30,
  swim: 0,
  height: 1.75,
  buoyancy: 0,
  swimSpeed: 1.2,
  drag: 1,
};

function run(input: NaturalBuoyancyInput, y0: number, seconds: number) {
  let s = { y: y0, vy: 0 };
  for (let i = 0; i < seconds * 60; i++) s = stepNaturalBuoyancy(s, input, 1 / 60);
  return s;
}

describe("float belt", () => {
  test("holds the eyes above the water at the default depth", () => {
    const e = eyeAboveWaterWithBelt(1.75, 0.35);
    expect(e).toBeGreaterThan(0.1);
    expect(e).toBeLessThan(0.4);
  });
  test("a deeper belt lowers the head", () => {
    expect(eyeAboveWaterWithBelt(1.75, 0.8)).toBeLessThan(eyeAboveWaterWithBelt(1.75, 0.2));
  });
});

describe("natural buoyancy (belt off)", () => {
  test("submerged fraction goes 0..1", () => {
    expect(submergedFraction(5, 0, 1.75)).toBe(0);
    expect(submergedFraction(-5, 0, 1.75)).toBe(1);
  });

  test("a slightly heavy body sinks slowly and stops at the sea bed", () => {
    const s = run({ ...base, buoyancy: -0.02 }, 0, 4);
    expect(s.y).toBeLessThan(-0.5);
    // Terminal speed in water stays gentle.
    expect(Math.abs(s.vy)).toBeLessThan(0.6);
    const bottom = run({ ...base, buoyancy: -0.02, floorY: -5 }, 0, 60);
    expect(bottom.y).toBeCloseTo(-5 + 1.75 * 0.932, 3);
  });

  test("a light body floats up and settles with the face out", () => {
    const want = naturalFloatEyeAboveWater(1.75, 0.08)!;
    const s = run({ ...base, buoyancy: 0.08 }, -3, 40);
    expect(s.y).toBeCloseTo(want, 1);
    expect(Math.abs(s.vy)).toBeLessThan(0.05);
  });

  test("swimming up beats sinking", () => {
    const s = run({ ...base, buoyancy: -0.05, swim: 1 }, -4, 2);
    expect(s.y).toBeGreaterThan(-3);
  });

  test("survives a huge frame and bad numbers", () => {
    const s = stepNaturalBuoyancy({ y: NaN, vy: Infinity }, base, 5);
    expect(Number.isFinite(s.y)).toBe(true);
    expect(Number.isFinite(s.vy)).toBe(true);
  });
});
