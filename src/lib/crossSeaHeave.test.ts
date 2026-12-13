import { describe, expect, test } from "bun:test";
import { CROSS_CROSS_AMP, CROSS_MAIN_AMP, CrossSeaHeave, mergeCrossPhasors } from "./crossSeaHeave";

describe("mergeCrossPhasors", () => {
  test("adds two same-rate sines exactly", () => {
    for (const d of [0, 0.7, 2, Math.PI, -2.5]) {
      const m = mergeCrossPhasors(Math.cos(d), Math.sin(d));
      for (const phi of [0, 1, 2.2, 4]) {
        const real = CROSS_MAIN_AMP * Math.sin(phi) + CROSS_CROSS_AMP * Math.sin(phi + d);
        expect(m.amp * Math.sin(phi + m.shift)).toBeCloseTo(real, 9);
      }
    }
  });
});

describe("CrossSeaHeave", () => {
  test("snaps on first use, then eases and keeps a unit vector", () => {
    const h = new CrossSeaHeave();
    h.update(1, 1 / 60);
    expect(h.cos).toBeCloseTo(Math.cos(1), 9);
    h.update(1 + Math.PI / 2, 1 / 60);
    expect(Math.hypot(h.cos, h.sin)).toBeCloseTo(1, 9);
    expect(Math.atan2(h.sin, h.cos)).toBeLessThan(1.1);
    for (let i = 0; i < 60 * 20; i++) h.update(1 + Math.PI / 2, 1 / 60);
    expect(Math.atan2(h.sin, h.cos)).toBeCloseTo(1 + Math.PI / 2, 3);
  });
});
