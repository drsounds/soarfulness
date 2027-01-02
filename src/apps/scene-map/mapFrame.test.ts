import { describe, expect, test } from "bun:test";
import {
  MIN_MAP_SIZE,
  clampView,
  computeMapFrame,
  fitView,
  mapImageSize,
  mapToWorld,
  worldToMap,
  yawToMapRotation,
  zoomAt,
} from "./mapFrame";

describe("computeMapFrame", () => {
  test("covers the scene bounds with padding, centered on them", () => {
    const f = computeMapFrame({ minX: -100, minZ: -50, maxX: 100, maxZ: 50 });
    expect(f.minX).toBeLessThan(-100);
    expect(f.minZ).toBeLessThan(-50);
    expect(f.minX + f.width).toBeGreaterThan(100);
    expect(f.minZ + f.height).toBeGreaterThan(50);
    expect(f.minX + f.width / 2).toBeCloseTo(0);
    expect(f.minZ + f.height / 2).toBeCloseTo(0);
  });

  test("extra points (player, spawns) stay on the map", () => {
    const f = computeMapFrame({ minX: 0, minZ: 0, maxX: 50, maxZ: 50 }, [{ x: 300, z: -20 }]);
    const { u, v } = worldToMap(f, { x: 300, z: -20 });
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThan(1);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
  });

  test("no scene: a minimum-size square around the points", () => {
    const f = computeMapFrame(null, [{ x: 10, z: 20 }]);
    expect(f.width).toBe(MIN_MAP_SIZE);
    expect(f.height).toBe(MIN_MAP_SIZE);
    expect(f.minX + f.width / 2).toBe(10);
    expect(f.minZ + f.height / 2).toBe(20);
    expect(computeMapFrame(null).width).toBe(MIN_MAP_SIZE);
  });

  test("a very thin scene gets widened to at most 3:1", () => {
    const f = computeMapFrame({ minX: -500, minZ: -1, maxX: 500, maxZ: 1 });
    expect(f.width / f.height).toBeLessThanOrEqual(3 + 1e-9);
  });
});

describe("map ↔ world", () => {
  const f = { minX: -20, minZ: 40, width: 100, height: 50 };
  test("round trip", () => {
    const w = mapToWorld(f, 0.25, 0.8);
    expect(w).toEqual({ x: 5, z: 80 });
    expect(worldToMap(f, w)).toEqual({ u: 0.25, v: 0.8 });
  });
  test("north (-z) is up", () => {
    expect(worldToMap(f, { x: 0, z: 40 }).v).toBe(0);
  });
  test("image size keeps the aspect", () => {
    expect(mapImageSize(f, 1000)).toEqual({ w: 1000, h: 500 });
  });
  test("yaw 0 looks up the map; yaw +90° (looking -x) points left", () => {
    expect(yawToMapRotation(0)).toBe(-0);
    expect(yawToMapRotation(Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
  });
});

describe("view", () => {
  const vp = { w: 400, h: 300 };
  const map = { w: 1000, h: 500 };
  test("fit centers the map", () => {
    const v = fitView(vp, map);
    expect(v.scale).toBeCloseTo(0.4);
    expect(v.tx).toBeCloseTo(0);
    expect(v.ty).toBeCloseTo((300 - 200) / 2);
  });
  test("zoom keeps the point under the finger", () => {
    const fit = 0.4;
    const v0 = fitView(vp, map);
    const v1 = zoomAt(v0, 2, 200, 150, fit, vp, map);
    expect(v1.scale).toBeCloseTo(0.8);
    expect((200 - v1.tx) / v1.scale).toBeCloseTo((200 - v0.tx) / v0.scale);
    expect((150 - v1.ty) / v1.scale).toBeCloseTo((150 - v0.ty) / v0.scale);
  });
  test("zoom is clamped to the fit scale", () => {
    const v = zoomAt(fitView(vp, map), 0.1, 0, 0, 0.4, vp, map);
    expect(v.scale).toBeCloseTo(0.4);
  });
  test("panning can't leave the map", () => {
    const v = clampView({ scale: 1, tx: 500, ty: -9999 }, vp, map);
    expect(v.tx).toBe(0);
    expect(v.ty).toBe(300 - 500);
  });
});
