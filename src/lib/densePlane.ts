import * as THREE from "three";

// The seafloor and the cloud decks are flat planes hundreds of kilometres
// wide that recenter on the camera every frame. Built as a plain
// PlaneGeometry(size, size, 32, 32), every cell was ~28 km across and the
// camera always sat right on the shared corner of four of them. The GPU then
// had to interpolate the world-position varying (which drives the sand
// texture and the cloud noise) across triangles whose corners were tens of
// kilometres away and partly behind the near plane. That interpolation loses
// precision, so the floor showed a seam along the cell edges under the
// camera, and on one side the pattern smeared out into a long stretched
// wedge.
//
// This grid keeps the same overall size, but its rows and columns are spaced
// geometrically out from the centre: the cells under the camera are about
// `innerCell` wide and they grow towards the edge. Every on-screen fragment
// near the camera then interpolates between nearby vertices.

/**
 * Offsets 0, o1, ..., oN = half, spaced geometrically so o1 = innerCell.
 */
export function geometricOffsets(
  half: number,
  segmentsPerHalf: number,
  innerCell: number,
): number[] {
  const n = Math.max(1, Math.floor(segmentsPerHalf));
  if (innerCell * n >= half) {
    return Array.from({ length: n + 1 }, (_, k) => (half * k) / n);
  }
  // Find r > 1 with innerCell * (r^n - 1) / (r - 1) = half.
  const total = (r: number) => (innerCell * (Math.pow(r, n) - 1)) / (r - 1);
  let lo = 1 + 1e-9;
  let hi = 2;
  while (total(hi) < half) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (total(mid) < half) lo = mid;
    else hi = mid;
  }
  const r = (lo + hi) / 2;
  const out = [0];
  let cell = innerCell;
  let acc = 0;
  for (let k = 1; k <= n; k++) {
    acc += cell;
    out.push(acc);
    cell *= r;
  }
  out[n] = half; // remove rounding drift at the edge
  return out;
}

/**
 * A horizontal (XZ, facing +Y) square plane of side `size`, centred on the
 * origin, with fine cells in the middle and coarse ones at the edge. UVs run
 * 0..1 across the plane like PlaneGeometry's after rotateX(-PI / 2).
 */
export function buildCenterDensePlane(
  size: number,
  segmentsPerHalf = 32,
  innerCell = 1,
): THREE.BufferGeometry {
  const half = size / 2;
  const offs = geometricOffsets(half, segmentsPerHalf, innerCell);
  const coords = [
    ...offs
      .slice(1)
      .reverse()
      .map((o) => -o),
    ...offs,
  ];
  const count = coords.length;
  const positions = new Float32Array(count * count * 3);
  const normals = new Float32Array(count * count * 3);
  const uvs = new Float32Array(count * count * 2);
  for (let iz = 0; iz < count; iz++) {
    for (let ix = 0; ix < count; ix++) {
      const v = iz * count + ix;
      positions[v * 3] = coords[ix];
      positions[v * 3 + 1] = 0;
      positions[v * 3 + 2] = coords[iz];
      normals[v * 3 + 1] = 1;
      uvs[v * 2] = coords[ix] / size + 0.5;
      uvs[v * 2 + 1] = 0.5 - coords[iz] / size;
    }
  }
  const indices: number[] = [];
  for (let iz = 0; iz < count - 1; iz++) {
    for (let ix = 0; ix < count - 1; ix++) {
      const a = iz * count + ix;
      const b = a + 1;
      const c = a + count;
      const d = c + 1;
      // Counter-clockwise seen from above (+Y), so the front face is up.
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}
