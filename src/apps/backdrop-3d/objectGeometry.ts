import * as THREE from "three";
import type { SkylineObject } from "./skyline";

// 3D-BAKGRUND, step 3: stand the skyline objects up as solid shapes.
//
// Built in the panorama's own frame, around the capture point (the origin,
// at the photo's eye height): column u looks along (cos φ, 0, sin φ) with
// φ = (u - 0.5)·2π, the same mapping panoUv() samples with. Every vertex
// sits exactly on the ray the photo saw it along, so from the capture point
// the objects look pixel-for-pixel like the skybox; from anywhere else they
// shift with parallax like real things.
//
// Each object is a lens-shaped block: its front bulges toward the viewer and
// its back away from it, meeting at the two ends (so it needs no end caps),
// with a flat roof at the skyline height. Attributes for the shader:
//   aEdge  angle (radians) to the object's nearer outer end, for the end fade
//   aFace  0 = front (faces the capture point), 1 = roof, 2 = back

export type BackdropGeometryOptions = {
  /** Distance (m) from the capture point to the objects. */
  distance: number;
  /** Depth as a share of the object's width (0 = flat cards). */
  depth: number;
  /** How much nearer the tallest objects stand (0..1). */
  depthVariation: number;
  /** How far (m) below the capture point the objects reach. */
  baseDrop: number;
};

/** aEdge for an end that doesn't fade (far past any fade width). */
const NO_FADE = 10;

/** The elevation that counts as "very tall" for the depth variation. */
const TALL = (25 * Math.PI) / 180;

export function buildBackdropGeometry(
  objects: SkylineObject[],
  profileWidth: number,
  opts: BackdropGeometryOptions,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const edge: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  const colRad = (Math.PI * 2) / profileWidth;
  const bottom = -opts.baseDrop;

  // Each object's own distance: tall ones stand a little nearer.
  const own = objects.map((o) => {
    const n = o.heights.length;
    const core = o.heights.slice(o.padL, n - o.padR);
    const mean = core.reduce((s, e) => s + e, 0) / Math.max(1, core.length);
    return {
      d0: opts.distance * (1 - opts.depthVariation * Math.min(1, mean / TALL) * 0.5),
      center: o.start + o.padL + core.length / 2,
    };
  });
  // Pieces cut from one long run share a distance curve that passes through
  // each piece's own distance at its middle. With the lens closing to zero
  // thickness at both ends, neighbours share their joining column's
  // vertices exactly, so no gap opens between them from any side.
  const runOf: number[] = [];
  for (let k = 0, run = 0; k < objects.length; k++) {
    runOf.push(run);
    if (objects[k].fadeR) run++;
  }
  const distanceAt = (k: number, col: number) => {
    const run = runOf[k];
    let lo = k;
    while (lo > 0 && runOf[lo - 1] === run && own[lo].center > col) lo--;
    let hi = lo;
    while (hi + 1 < objects.length && runOf[hi + 1] === run && own[hi + 1].center <= col) hi++;
    const a = own[hi];
    const b = hi + 1 < objects.length && runOf[hi + 1] === run ? own[hi + 1] : null;
    if (!b || col <= a.center) return a.d0;
    const t = Math.min(1, (col - a.center) / Math.max(1, b.center - a.center));
    return a.d0 + (b.d0 - a.d0) * t * t * (3 - 2 * t);
  };

  for (let k = 0; k < objects.length; k++) {
    const o = objects[k];
    const n = o.heights.length;
    if (n < 2) continue;
    const d0 = own[k].d0;
    const widthRad = n * colRad;
    // Depth from the object's width (a wide waterfront is deep, a lone tower
    // thin), capped so the back never reaches past twice the distance.
    const thick = Math.min(d0 * 0.8, d0 * widthRad * opts.depth);
    const dist = Array.from({ length: n }, (_, i) => distanceAt(k, o.start + i + 0.5));

    const ring = (faceId: number, fn: (i: number) => [number, number, number]) => {
      const base = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const [x, y, z] = fn(i);
        pos.push(x, y, z);
        edge.push(
          Math.min(o.fadeL ? i * colRad : NO_FADE, o.fadeR ? (n - 1 - i) * colRad : NO_FADE),
        );
        face.push(faceId);
      }
      return base;
    };
    const dirs = Array.from({ length: n }, (_, i) => {
      const u = (o.start + i + 0.5) / profileWidth;
      const phi = (u - 0.5) * Math.PI * 2;
      return [Math.cos(phi), Math.sin(phi)] as const;
    });
    const bulge = (i: number) => 0.5 * thick * Math.sin((Math.PI * i) / (n - 1));
    const front = (i: number) => dist[i] - bulge(i);
    const back = (i: number) => dist[i] + bulge(i);
    // The roof sits where the front's top ray is: flat at that height.
    const roofY = (i: number) => front(i) * Math.tan(o.heights[i]);

    const fb = ring(0, (i) => [dirs[i][0] * front(i), bottom, dirs[i][1] * front(i)]);
    const ft = ring(0, (i) => [dirs[i][0] * front(i), roofY(i), dirs[i][1] * front(i)]);
    const rf = ring(1, (i) => [dirs[i][0] * front(i), roofY(i), dirs[i][1] * front(i)]);
    const rb = ring(1, (i) => [dirs[i][0] * back(i), roofY(i), dirs[i][1] * back(i)]);
    const bt = ring(2, (i) => [dirs[i][0] * back(i), roofY(i), dirs[i][1] * back(i)]);
    const bb = ring(2, (i) => [dirs[i][0] * back(i), bottom, dirs[i][1] * back(i)]);

    // Winding: φ grows counterclockwise seen from above, so each quad is
    // ordered to face outward (front toward the origin, back away).
    for (let i = 0; i < n - 1; i++) {
      index.push(fb + i, ft + i, fb + i + 1, ft + i, ft + i + 1, fb + i + 1);
      index.push(rf + i, rb + i, rf + i + 1, rb + i, rb + i + 1, rf + i + 1);
      index.push(bb + i, bb + i + 1, bt + i, bt + i, bb + i + 1, bt + i + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 1));
  geo.setAttribute("aFace", new THREE.Float32BufferAttribute(face, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
