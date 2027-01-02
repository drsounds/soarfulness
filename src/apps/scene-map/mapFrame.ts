// KARTA map geometry: which rectangle of the world (x/z, metres) the map
// shows, and conversions between world x/z and map coordinates (0..1, u to
// the right = +x, v down = +z, so north (-z, where yaw 0 looks) is up).
// Pure math, no three.js, so it is unit tested on its own.

export type MapFrame = {
  /** World x at the map's left edge. */
  minX: number;
  /** World z at the map's top edge. */
  minZ: number;
  /** World metres across (x) and down (z). */
  width: number;
  height: number;
};

export type XZ = { x: number; z: number };

/** Smallest map side (m), so a tiny or empty scene still gets room to move. */
export const MIN_MAP_SIZE = 40;
/** Extra room around the scene, as a share of its longest side. */
export const MAP_PADDING = 0.08;
/** Longest side never exceeds this many times the shortest (very thin scenes). */
export const MAX_MAP_ASPECT = 3;

/**
 * The map rectangle covering a scene's bounds (null = no scene loaded) and a
 * few points that must stay on the map (the player, spawn points), padded
 * and widened to at least MIN_MAP_SIZE on each side.
 */
export function computeMapFrame(
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number } | null,
  points: XZ[] = [],
): MapFrame {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  const grow = (x: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  };
  if (bounds) {
    grow(bounds.minX, bounds.minZ);
    grow(bounds.maxX, bounds.maxZ);
  }
  for (const p of points) grow(p.x, p.z);
  if (!Number.isFinite(minX)) {
    minX = maxX = 0;
    minZ = maxZ = 0;
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  let w = maxX - minX;
  let h = maxZ - minZ;
  const pad = Math.max(w, h) * MAP_PADDING;
  w = Math.max(MIN_MAP_SIZE, w + pad * 2);
  h = Math.max(MIN_MAP_SIZE, h + pad * 2);
  w = Math.max(w, h / MAX_MAP_ASPECT);
  h = Math.max(h, w / MAX_MAP_ASPECT);
  return { minX: cx - w / 2, minZ: cz - h / 2, width: w, height: h };
}

/** World x/z → map u/v (0..1 inside the map). */
export function worldToMap(f: MapFrame, p: XZ): { u: number; v: number } {
  return { u: (p.x - f.minX) / f.width, v: (p.z - f.minZ) / f.height };
}

/** Map u/v → world x/z. */
export function mapToWorld(f: MapFrame, u: number, v: number): XZ {
  return { x: f.minX + u * f.width, z: f.minZ + v * f.height };
}

/** Pixel size of the rendered map image: longest side `maxSide`, aspect kept. */
export function mapImageSize(f: MapFrame, maxSide = 1024): { w: number; h: number } {
  const k = maxSide / Math.max(f.width, f.height);
  return {
    w: Math.max(16, Math.round(f.width * k)),
    h: Math.max(16, Math.round(f.height * k)),
  };
}

/**
 * CSS rotation (radians, clockwise) of an up-pointing arrow so it points the
 * way a yaw looks on the map. yaw follows yawRef's convention: 0 looks down
 * world -z (map up), forward = (-sin yaw, -cos yaw).
 */
export function yawToMapRotation(yaw: number): number {
  return -yaw;
}

/** View transform of the zoomable map: screen = offset + map px * scale. */
export type MapView = { scale: number; tx: number; ty: number };

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 12;

/**
 * Zoom the view by `factor` around a screen point (px inside the viewport),
 * keeping that point fixed, then clamp so the map can't leave the viewport.
 * `fit` is the scale at which the whole map fits the viewport.
 */
export function zoomAt(
  view: MapView,
  factor: number,
  px: number,
  py: number,
  fit: number,
  viewport: { w: number; h: number },
  map: { w: number; h: number },
): MapView {
  const min = fit * MIN_ZOOM;
  const max = fit * MAX_ZOOM;
  const scale = Math.min(max, Math.max(min, view.scale * factor));
  const k = scale / view.scale;
  return clampView(
    { scale, tx: px - (px - view.tx) * k, ty: py - (py - view.ty) * k },
    viewport,
    map,
  );
}

/**
 * Keep the map on screen: a side smaller than the viewport stays centered,
 * a larger one can't be panned past its edges.
 */
export function clampView(
  view: MapView,
  viewport: { w: number; h: number },
  map: { w: number; h: number },
): MapView {
  const axis = (t: number, size: number, vp: number) => {
    if (size <= vp) return (vp - size) / 2;
    return Math.min(0, Math.max(vp - size, t));
  };
  return {
    scale: view.scale,
    tx: axis(view.tx, map.w * view.scale, viewport.w),
    ty: axis(view.ty, map.h * view.scale, viewport.h),
  };
}

/** The view that fits the whole map in the viewport, centered. */
export function fitView(
  viewport: { w: number; h: number },
  map: { w: number; h: number },
): MapView {
  const scale = Math.min(viewport.w / map.w, viewport.h / map.h);
  return clampView({ scale, tx: 0, ty: 0 }, viewport, map);
}
