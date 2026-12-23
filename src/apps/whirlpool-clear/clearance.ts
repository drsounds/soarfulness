// Pure xz geometry for VIRVELFRIZON: does an axis-aligned footprint reach
// into a circle, and how far must it slide along a direction to clear it.

export type Footprint = { minX: number; maxX: number; minZ: number; maxZ: number };

/** True when the footprint and the circle (cx, cz, r) overlap. */
export function footprintHitsCircle(f: Footprint, cx: number, cz: number, r: number): boolean {
  const px = Math.min(Math.max(cx, f.minX), f.maxX);
  const pz = Math.min(Math.max(cz, f.minZ), f.maxZ);
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz < r * r;
}

/** True when the footprint covers the whole circle (a ground or floor round it). */
export function footprintCoversCircle(f: Footprint, cx: number, cz: number, r: number): boolean {
  return f.minX <= cx - r && f.maxX >= cx + r && f.minZ <= cz - r && f.maxZ >= cz + r;
}

/**
 * The direction (unit xz) to push a footprint: straight away from the
 * circle's center through the footprint's own center, or `fallback` when
 * the two centers (nearly) coincide.
 */
export function pushDirection(
  f: Footprint,
  cx: number,
  cz: number,
  fallback: readonly [number, number] = [1, 0],
): [number, number] {
  const dx = (f.minX + f.maxX) / 2 - cx;
  const dz = (f.minZ + f.maxZ) / 2 - cz;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return [fallback[0], fallback[1]];
  return [dx / len, dz / len];
}

/**
 * The shortest distance (m) to slide the footprint along (dx, dz) (unit)
 * until it no longer overlaps the circle; 0 when it already doesn't.
 */
export function pushDistance(
  f: Footprint,
  cx: number,
  cz: number,
  r: number,
  dx: number,
  dz: number,
): number {
  if (r <= 0 || !footprintHitsCircle(f, cx, cz, r)) return 0;
  const moved = (t: number): Footprint => ({
    minX: f.minX + dx * t,
    maxX: f.maxX + dx * t,
    minZ: f.minZ + dz * t,
    maxZ: f.maxZ + dz * t,
  });
  // Sliding by r plus the footprint's diagonal always clears the circle.
  let lo = 0;
  let hi = 2 * r + Math.hypot(f.maxX - f.minX, f.maxZ - f.minZ);
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (footprintHitsCircle(moved(mid), cx, cz, r)) lo = mid;
    else hi = mid;
  }
  return hi;
}
