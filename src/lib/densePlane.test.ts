import { describe, expect, test } from "bun:test";
import { buildCenterDensePlane, geometricOffsets } from "./densePlane";

describe("center-dense plane", () => {
  test("offsets start at the inner cell size and end at the half size", () => {
    const offs = geometricOffsets(450000, 32, 1);
    expect(offs.length).toBe(33);
    expect(offs[0]).toBe(0);
    expect(offs[1]).toBeCloseTo(1);
    expect(offs[32]).toBe(450000);
    for (let i = 1; i < offs.length; i++) expect(offs[i]).toBeGreaterThan(offs[i - 1]);
  });

  test("falls back to even spacing when the inner cell is already too big", () => {
    expect(geometricOffsets(10, 5, 4)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  test("spans the full size, lies flat and faces up", () => {
    const geo = buildCenterDensePlane(900000, 32, 1);
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    expect(box.min.x).toBe(-450000);
    expect(box.max.z).toBe(450000);
    expect(box.min.y).toBe(0);
    expect(box.max.y).toBe(0);
    const pos = geo.getAttribute("position");
    const idx = geo.getIndex()!;
    const a = idx.getX(0);
    const b = idx.getX(1);
    const c = idx.getX(2);
    const ab = [pos.getX(b) - pos.getX(a), pos.getZ(b) - pos.getZ(a)];
    const ac = [pos.getX(c) - pos.getX(a), pos.getZ(c) - pos.getZ(a)];
    // y component of (b - a) x (c - a) is positive for a face pointing up.
    expect(ab[1] * ac[0] - ab[0] * ac[1]).toBeGreaterThan(0);
  });
});
