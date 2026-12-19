import { describe, expect, test } from "bun:test";
import {
  CLOUD_MASK_RES,
  CLOUD_MAX_LAYERS,
  DEFAULT_CLOUD_STYLE,
  decodeMask,
  encodeMask,
  makeCustomCloudLayer,
  paintMask,
  randomMask,
  sanitizeCloudStyle,
  sanitizeCustomCloudLayers,
  sanitizeMask,
} from "./cloudLayers";
import { CLOUDS_3D_DEFAULTS, CLOUDS_3D_SETTING_KEYS } from "./settings";

const N = CLOUD_MASK_RES * CLOUD_MASK_RES;

describe("cloud style", () => {
  test("defaults reproduce the old look and keep old saves valid", () => {
    expect(sanitizeCloudStyle(undefined)).toEqual(DEFAULT_CLOUD_STYLE);
    expect(CLOUDS_3D_DEFAULTS.skyClouds3dStyle).toEqual(DEFAULT_CLOUD_STYLE);
    // The three original keys are still there, unchanged.
    for (const k of ["bottomClouds3d", "midClouds3d", "skyClouds3d"] as const) {
      expect(CLOUDS_3D_SETTING_KEYS).toContain(k);
      expect(CLOUDS_3D_DEFAULTS[k]).toBe(false);
    }
  });

  test("clamps, fixes colors and drops a broken mask", () => {
    const s = sanitizeCloudStyle({
      size: 99,
      count: -1,
      color: "red",
      shadeColor: "#ABCDEF",
      shading: 2,
      mask: "zz",
      standalone: true,
    });
    expect(s.size).toBe(5);
    expect(s.count).toBe(0.1);
    expect(s.color).toBe("#ffffff");
    expect(s.shadeColor).toBe("#abcdef");
    expect(s.shading).toBe(1);
    expect(s.mask).toBe("");
    expect(s.standalone).toBe(true);
  });
});

describe("mask", () => {
  test("empty mask means clouds everywhere", () => {
    expect(decodeMask("").every((v) => v === 1)).toBe(true);
  });

  test("encode/decode round trip", () => {
    const cells = new Float32Array(N);
    cells[0] = 1;
    cells[5] = 0.5;
    const m = encodeMask(cells);
    expect(m.length).toBe(N);
    expect(sanitizeMask(m)).toBe(m);
    const back = decodeMask(m);
    expect(back[0]).toBe(1);
    expect(back[5]).toBeCloseTo(0.5, 1);
    expect(back[6]).toBe(0);
  });

  test("painting wraps over the edge", () => {
    const cells = new Float32Array(N);
    paintMask(cells, 0.2, 0.2, 2, 1, 1);
    expect(cells[0]).toBeGreaterThan(0.5);
    // Opposite corner gets paint through the wrap.
    expect(cells[N - 1]).toBeGreaterThan(0);
  });

  test("random mask is a valid map with some sky and some cloud", () => {
    const cells = decodeMask(randomMask(42));
    expect(cells.some((v) => v === 0)).toBe(true);
    expect(cells.some((v) => v > 0.5)).toBe(true);
  });
});

describe("own cloud layers", () => {
  test("new layers stack upward", () => {
    const a = makeCustomCloudLayer([]);
    const b = makeCustomCloudLayer([a]);
    expect(a.altitude).toBe(2000);
    expect(b.altitude).toBe(2500);
    expect(a.id).not.toBe(b.id);
    expect(a.standalone).toBe(true);
  });

  test("sanitize keeps a capped, well-formed list with unique ids", () => {
    expect(sanitizeCustomCloudLayers("nope")).toEqual([]);
    const many = Array.from({ length: 20 }, () => ({
      id: "same",
      altitude: 1e9,
      color: "#000000",
    }));
    const out = sanitizeCustomCloudLayers(many);
    expect(out.length).toBe(CLOUD_MAX_LAYERS);
    expect(new Set(out.map((l) => l.id)).size).toBe(out.length);
    expect(out[0].altitude).toBe(20000);
    expect(out[0].color).toBe("#000000");
    expect(out[0].flat).toBe(true);
    expect(out[0].puffs).toBe(true);
  });
});
