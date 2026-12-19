import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { backdropAnchor } from "./anchor";
import { fillCleanPlate, plateMask } from "./cleanPlate";
import { buildBackdropGeometry } from "./objectGeometry";
import { detectSkyline, findObjects, isSkyPixel } from "./skyline";

const W = 256;
const H = 128;
const SKY = [120, 170, 230];
const WALL = [200, 170, 120];

/** A blue-sky panorama with warm "buildings" standing on the horizon. */
function panorama(buildings: { x0: number; x1: number; rows: number }[]) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const b = buildings.find((b) => x >= b.x0 && x < b.x1 && y < H / 2 && y >= H / 2 - b.rows);
      const c = y >= H / 2 ? [40, 70, 90] : b ? WALL : SKY;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  }
  return data;
}

const deg = (d: number) => (d * Math.PI) / 180;

describe("skyline", () => {
  test("sky and facade colors", () => {
    expect(isSkyPixel(SKY[0], SKY[1], SKY[2])).toBe(true);
    expect(isSkyPixel(235, 238, 242)).toBe(true); // white cloud
    expect(isSkyPixel(WALL[0], WALL[1], WALL[2])).toBe(false);
    expect(isSkyPixel(60, 110, 70)).toBe(false); // trees / copper
    expect(isSkyPixel(50, 55, 60)).toBe(false); // dark roof
  });

  test("finds building heights per column", () => {
    const p = detectSkyline(panorama([{ x0: 40, x1: 60, rows: 10 }]), W, H);
    expect(p.elevation[50]).toBeCloseTo((10 / H) * Math.PI, 5);
    expect(p.elevation[20]).toBe(0);
    expect(p.elevation[100]).toBe(0);
  });

  test("a cloud's underside high up is not an object", () => {
    const data = panorama([]);
    for (let x = 100; x < 140; x++) {
      for (let y = 10; y < 14; y++) {
        const i = (y * W + x) * 4;
        data[i] = 90;
        data[i + 1] = 90;
        data[i + 2] = 95;
      }
    }
    const p = detectSkyline(data, W, H);
    expect(p.elevation[120]).toBe(0);
  });

  test("splits into objects, joins small gaps, drops the low ones", () => {
    const p = detectSkyline(
      panorama([
        { x0: 20, x1: 40, rows: 8 },
        { x0: 41, x1: 50, rows: 6 }, // 1-column gap: same object
        { x0: 120, x1: 140, rows: 12 },
        { x0: 200, x1: 220, rows: 1 }, // under the minimum height
      ]),
      W,
      H,
    );
    const objs = findObjects(p, { minElevation: deg(2), pad: 0, maxWidth: deg(90) });
    expect(objs.length).toBe(2);
    expect(objs[0].start).toBe(20);
    expect(objs[0].heights.length).toBe(30);
    expect(objs[1].start).toBe(120);
  });

  test("an object across the seam stays whole", () => {
    const p = detectSkyline(
      panorama([
        { x0: 0, x1: 10, rows: 8 },
        { x0: 246, x1: 256, rows: 8 },
      ]),
      W,
      H,
    );
    const objs = findObjects(p, { minElevation: deg(2), pad: 0 });
    expect(objs.length).toBe(1);
    expect(objs[0].heights.length).toBe(20);
  });

  test("a skyline all the way round opens at its lowest point", () => {
    const p = detectSkyline(
      panorama([
        { x0: 0, x1: 100, rows: 8 },
        { x0: 100, x1: 110, rows: 4 },
        { x0: 110, x1: 256, rows: 8 },
      ]),
      W,
      H,
    );
    const objs = findObjects(p, { minElevation: deg(2), pad: 0, maxWidth: deg(400) });
    expect(objs.length).toBe(1);
    expect(objs[0].heights.length).toBe(W);
    expect(objs[0].start % W).toBeGreaterThanOrEqual(98);
    expect(objs[0].start % W).toBeLessThanOrEqual(110);
  });

  test("far water before the shore is skipped", () => {
    const data = panorama([{ x0: 40, x1: 60, rows: 14 }]);
    // Three rows of sky-colored water at the bottom of the building.
    for (let y = H / 2 - 3; y < H / 2; y++) {
      for (let x = 40; x < 60; x++) {
        const i = (y * W + x) * 4;
        data[i] = SKY[0];
        data[i + 1] = SKY[1];
        data[i + 2] = SKY[2];
      }
    }
    const p = detectSkyline(data, W, H);
    expect(p.elevation[50]).toBeCloseTo((14 / H) * Math.PI, 5);
  });

  test("long waterfronts are cut into pieces", () => {
    const p = detectSkyline(panorama([{ x0: 10, x1: 130, rows: 8 }]), W, H);
    const objs = findObjects(p, { minElevation: deg(2), pad: 0, maxWidth: deg(60) });
    expect(objs.length).toBeGreaterThan(1);
    // The right piece starts on the left piece's last column; no fade there.
    expect(objs.reduce((s, o) => s + o.heights.length, 0)).toBe(120 + objs.length - 1);
    expect(objs[1].fadeL).toBe(false);
    expect(objs[0].fadeR).toBe(false);
    expect(objs[1].start).toBe(objs[0].start + objs[0].heights.length - 1);
  });
});

describe("clean plate", () => {
  test("paints sky over the objects only", () => {
    const data = panorama([{ x0: 40, x1: 60, rows: 10 }]);
    const p = detectSkyline(data, W, H);
    const mask = plateMask(p, findObjects(p, { minElevation: deg(2) }));
    expect(fillCleanPlate(data, W, H, mask)).toBe(true);
    const at = (x: number, y: number) =>
      Array.from(data.slice((y * W + x) * 4, (y * W + x) * 4 + 3));
    expect(at(50, H / 2 - 3)).toEqual(SKY);
    expect(at(50, H / 2 + 3)).toEqual([40, 70, 90]); // water below untouched
    expect(at(150, H / 2 - 3)).toEqual(SKY);
  });

  test("nothing to paint without objects", () => {
    const data = panorama([]);
    const p = detectSkyline(data, W, H);
    expect(fillCleanPlate(data, W, H, plateMask(p, []))).toBe(false);
  });
});

describe("geometry", () => {
  test("from the capture point every front vertex lies on its photo ray", () => {
    const p = detectSkyline(panorama([{ x0: 40, x1: 60, rows: 10 }]), W, H);
    const objs = findObjects(p, { minElevation: deg(2), pad: 0 });
    const geo = buildBackdropGeometry(objs, W, {
      distance: 400,
      depth: 0.4,
      depthVariation: 0.3,
      baseDrop: 8,
    });
    const pos = geo.getAttribute("position");
    const face = geo.getAttribute("aFace");
    const n = objs[0].heights.length;
    // The second ring is the front's top edge.
    for (let i = 0; i < n; i++) {
      const k = n + i;
      expect(face.getX(k)).toBe(0);
      const v = new THREE.Vector3(pos.getX(k), pos.getY(k), pos.getZ(k));
      const u = Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5;
      expect(u * W).toBeCloseTo(objs[0].start + i + 0.5, 3);
      expect(Math.atan2(v.y, Math.hypot(v.x, v.z))).toBeCloseTo(objs[0].heights[i], 4);
    }
  });
});

describe("geometry at a cut", () => {
  test("neighbouring pieces meet at the same depth", () => {
    const p = detectSkyline(
      panorama([
        { x0: 10, x1: 60, rows: 6 },
        { x0: 60, x1: 130, rows: 20 },
      ]),
      W,
      H,
    );
    const objs = findObjects(p, { minElevation: deg(2), maxWidth: deg(60) });
    expect(objs.length).toBeGreaterThan(1);
    const geo = buildBackdropGeometry(objs, W, {
      distance: 400,
      depth: 0.4,
      depthVariation: 1,
      baseDrop: 8,
    });
    const pos = geo.getAttribute("position");
    // Ring layout per object: 6 rings of n vertices; ring 0 is the front bottom.
    const front = (k: number, i: number) => {
      let base = 0;
      for (let j = 0; j < k; j++) base += objs[j].heights.length * 6;
      return Math.hypot(pos.getX(base + i), pos.getZ(base + i));
    };
    // The right piece's first column is the left piece's last: same vertex.
    const nL = objs[0].heights.length;
    expect(objs[1].start).toBe(objs[0].start + nL - 1);
    expect(front(0, nL - 1)).toBeCloseTo(front(1, 0), 6);
  });
});

describe("anchor", () => {
  test("parallax 1 stays at the center, 0 follows the camera, lag is capped", () => {
    const out = new THREE.Vector3();
    expect(backdropAnchor(new THREE.Vector3(30, 5, -40), 1.6, 1, 400, out).toArray()).toEqual([
      0, 1.6, 0,
    ]);
    expect(backdropAnchor(new THREE.Vector3(30, 5, -40), 1.6, 0, 400, out).toArray()).toEqual([
      30, 1.6, -40,
    ]);
    backdropAnchor(new THREE.Vector3(3000, 5, 0), 1.6, 1, 400, out);
    expect(out.x).toBeCloseTo(2800, 6);
  });
});
