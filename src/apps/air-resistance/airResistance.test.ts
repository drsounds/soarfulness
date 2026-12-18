import { describe, expect, test } from "bun:test";
import { hearAir, hearWind, motionGate } from "@/apps/wind/wind";
import {
  AIR_MAX_LAYERS,
  aboveWater,
  airInput,
  defaultAirLayers,
  layerMix,
  layerWindAt,
  makeAirLayer,
  sanitizeAirLayers,
} from "./airResistance";
import { AIR_RESISTANCE_DEFAULTS } from "./settings";

const noGust = defaultAirLayers().map((l) => ({ ...l, gust: 0 }));
const speedAt = (h: number) => {
  const w = layerWindAt(noGust, h, 0);
  return Math.hypot(w.x, w.z);
};

describe("altitude layers", () => {
  test("nothing below the first layer, more and more higher up", () => {
    expect(speedAt(10)).toBe(0);
    const s = [40, 150, 400, 1200].map(speedAt);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
  });

  test("a layer fades in over its ramp", () => {
    const l = noGust[1];
    expect(layerMix(l, l.height)).toBe(0);
    expect(layerMix(l, l.height + l.ramp / 2)).toBeCloseTo(0.5, 5);
    expect(layerMix(l, l.height + l.ramp)).toBe(1);
    expect(layerMix({ ...l, ramp: 0 }, l.height)).toBe(1);
  });

  test("strength scales and switched-off layers are skipped", () => {
    expect(Math.hypot(...Object.values(layerWindAt(noGust, 2000, 0, 2)))).toBeCloseTo(
      speedAt(2000) * 2,
      5,
    );
    const off = noGust.map((l) => ({ ...l, on: false }));
    expect(layerWindAt(off, 2000, 0)).toEqual({ x: 0, z: 0 });
  });

  test("sanitize keeps sane values and caps the count", () => {
    const many = Array.from({ length: 20 }, () => ({ height: -5, speed: "x", gust: 4 }));
    const out = sanitizeAirLayers(many);
    expect(out.length).toBe(AIR_MAX_LAYERS);
    expect(out[0].height).toBe(0);
    expect(out[0].speed).toBe(6);
    expect(out[0].gust).toBe(1);
    expect(sanitizeAirLayers(undefined).length).toBe(4);
    expect(sanitizeAirLayers([])).toEqual([]);
  });

  test("a new layer goes above the highest one and is stronger", () => {
    const l = makeAirLayer(noGust);
    expect(l.height).toBeGreaterThan(800);
    expect(l.speed).toBeGreaterThan(16);
  });
});

describe("air input", () => {
  const s = { ...AIR_RESISTANCE_DEFAULTS, airResistanceLayers: noGust };

  test("silent at and under the water", () => {
    for (const h of [-3, 0]) {
      const a = airInput(s, h, 0);
      expect(a.motionStrength).toBe(0);
      expect(a.layerWind).toEqual({ x: 0, z: 0 });
    }
    expect(aboveWater(2)).toBe(1);
    expect(airInput(s, 5, 0).motionStrength).toBe(1);
  });

  test("layers can be switched off on their own", () => {
    const a = airInput({ ...s, airResistanceLayersOn: false }, 2000, 0);
    expect(a.layerWind).toEqual({ x: 0, z: 0 });
    expect(a.motionStrength).toBe(1);
  });
});

describe("hearAir", () => {
  const fwd = { x: 0, z: 1 };
  const air = { layerWind: { x: 0, z: 0 }, motionStrength: 1, threshold: 3, vertical: true };

  test("threshold gate", () => {
    expect(motionGate(2, 3)).toBe(0);
    expect(motionGate(3, 3)).toBe(0);
    expect(motionGate(10, 3)).toBe(1);
    expect(motionGate(3.75, 3)).toBeGreaterThan(0);
  });

  test("moving fast into still air is heard head-on; slow motion is silent", () => {
    const fast = hearAir({ x: 0, z: 0 }, { x: 0, y: 0, z: 20 }, fwd, 0, air);
    expect(fast.apparent).toBeCloseTo(20, 5);
    expect(fast.facing).toBeCloseTo(1, 5);
    const slow = hearAir({ x: 0, z: 0 }, { x: 0, y: 0, z: 2 }, fwd, 0, air);
    expect(slow.apparent).toBe(0);
  });

  test("a headwind adds to it, a tailwind takes away", () => {
    const head = hearAir({ x: 0, z: -8 }, { x: 0, y: 0, z: 20 }, fwd, 0, air);
    const tail = hearAir({ x: 0, z: 8 }, { x: 0, y: 0, z: 20 }, fwd, 0, air);
    expect(head.apparent).toBeCloseTo(28, 5);
    expect(tail.apparent).toBeCloseTo(12, 5);
  });

  test("falling counts when vertical is on", () => {
    const fall = hearAir({ x: 0, z: 0 }, { x: 0, y: -30, z: 0 }, fwd, 0, air);
    expect(fall.apparent).toBeCloseTo(30, 5);
    const flat = hearAir({ x: 0, z: 0 }, { x: 0, y: -30, z: 0 }, fwd, 0, {
      ...air,
      vertical: false,
    });
    expect(flat.apparent).toBe(0);
  });

  test("strength 1 with no gate matches the plain wind hearing", () => {
    const a = hearAir({ x: 3, z: 1 }, { x: 0, y: 0, z: 20 }, fwd, 2, { ...air, vertical: false });
    const b = hearWind({ x: 3, z: 1 }, { x: 0, z: 20 }, fwd, 2);
    expect(a.apparent).toBeCloseTo(b.apparent, 6);
    expect(a.pan).toBeCloseTo(b.pan, 6);
  });
});
