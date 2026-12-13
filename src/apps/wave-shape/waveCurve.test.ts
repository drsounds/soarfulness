import { describe, expect, test } from "bun:test";
import { WAVE_SHAPE_SINE } from "./settings";
import {
  buildWaveShapeLut,
  evaluateWaveShape,
  sampleWaveShapeLut,
  sanitizeWaveShapePoints,
  WAVE_SHAPE_LUT_SIZE,
  WAVE_SHAPE_MAX_POINTS,
  WAVE_SHAPE_PRESETS,
} from "./waveCurve";

describe("sanitizeWaveShapePoints", () => {
  test("falls back to a sine for junk", () => {
    expect(sanitizeWaveShapePoints("nope")).toEqual(WAVE_SHAPE_SINE);
    expect(sanitizeWaveShapePoints([{ x: 0.3, y: 1 }])).toEqual(WAVE_SHAPE_SINE);
  });
  test("sorts, clamps, pins the first point to x = 0 and caps the count", () => {
    const out = sanitizeWaveShapePoints([
      { x: 0.6, y: 5, c: 0 },
      { x: 0.2, y: -0.5, c: 9 },
      { x: NaN, y: 0.1 },
    ]);
    expect(out[0].x).toBe(0);
    expect(out.map((p) => p.x)).toEqual([0, 0.2, 0.6]);
    expect(out[2].y).toBe(1);
    expect(out[1].c).toBe(1);
    const many = Array.from({ length: 60 }, (_, i) => ({ x: i / 60, y: 0, c: 0 }));
    expect(sanitizeWaveShapePoints(many).length).toBe(WAVE_SHAPE_MAX_POINTS);
  });
});

describe("evaluateWaveShape", () => {
  test("passes through every point and wraps at x = 1", () => {
    for (const preset of WAVE_SHAPE_PRESETS) {
      for (const p of preset.points) {
        expect(evaluateWaveShape(preset.points, preset.interp, p.x)).toBeCloseTo(p.y, 6);
      }
      const a = evaluateWaveShape(preset.points, preset.interp, 0);
      expect(evaluateWaveShape(preset.points, preset.interp, 0.99999)).toBeCloseTo(a, 3);
    }
  });
  test("smooth mode never overshoots the points", () => {
    for (const preset of WAVE_SHAPE_PRESETS.filter((p) => p.interp === "smooth")) {
      const hi = Math.max(...preset.points.map((p) => p.y));
      const lo = Math.min(...preset.points.map((p) => p.y));
      for (let i = 0; i < 500; i++) {
        const v = evaluateWaveShape(preset.points, "smooth", i / 500);
        expect(v).toBeLessThanOrEqual(hi + 1e-9);
        expect(v).toBeGreaterThanOrEqual(lo - 1e-9);
      }
    }
  });
  test("the default curve is close to a sine", () => {
    for (let i = 0; i < 64; i++) {
      const x = i / 64;
      expect(
        Math.abs(evaluateWaveShape(WAVE_SHAPE_SINE, "smooth", x) - Math.sin(x * Math.PI * 2)),
      ).toBeLessThan(0.08);
    }
  });
});

describe("lookup table", () => {
  test("has zero mean so the sea level stays put", () => {
    for (const preset of WAVE_SHAPE_PRESETS) {
      const lut = buildWaveShapeLut(preset.points, preset.interp);
      expect(lut.length).toBe(WAVE_SHAPE_LUT_SIZE);
      const mean = lut.reduce((a, b) => a + b, 0) / lut.length;
      expect(Math.abs(mean)).toBeLessThan(1e-6);
    }
  });
  test("samples by phase in radians, periodic in 2π", () => {
    const lut = buildWaveShapeLut(WAVE_SHAPE_SINE, "smooth");
    expect(sampleWaveShapeLut(lut, Math.PI / 2)).toBeCloseTo(1, 1);
    expect(sampleWaveShapeLut(lut, -Math.PI / 2)).toBeCloseTo(-1, 1);
    expect(sampleWaveShapeLut(lut, 0.3 + Math.PI * 6)).toBeCloseTo(sampleWaveShapeLut(lut, 0.3), 5);
  });
});
