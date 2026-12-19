// 3D-MOLN layer data: the look of each 3D cloud layer (size, amount, colors,
// shading, painted structure) and the user's own extra cloud layers (MOLNLAGER).
// Pure data + sanitizers, no three.js, so it is cheap to test and to load
// from a save, preset or share link.

/** Side length (cells) of a painted structure map. */
export const CLOUD_MASK_RES = 32;
/** Highest value one mask cell can hold (one hex digit per cell). */
export const CLOUD_MASK_MAX = 15;
/** How many own cloud layers (MOLNLAGER) can be added. */
export const CLOUD_MAX_LAYERS = 8;

export const CLOUD_SIZE_RANGE: [number, number] = [0.2, 5];
export const CLOUD_COUNT_RANGE: [number, number] = [0.1, 4];
export const CLOUD_THICKNESS_RANGE: [number, number] = [0.2, 4];
export const CLOUD_BRIGHTNESS_RANGE: [number, number] = [0.2, 2];
export const CLOUD_ALTITUDE_RANGE: [number, number] = [-200, 20000];

/**
 * How one layer of 3D puffs looks. The defaults reproduce the look 3D-MOLN
 * had before these settings existed.
 */
export type Cloud3dStyle = {
  /** Show the puffs even when the flat layer under them is turned off. */
  standalone: boolean;
  /** Puff size multiplier. */
  size: number;
  /** Amount multiplier: below 1 fewer clusters, above 1 more. */
  count: number;
  /** How tall the clusters tower (multiplier). */
  thickness: number;
  /** Sunlit color. */
  color: string;
  /** Color on the side away from the sun and at the cloud base. */
  shadeColor: string;
  /** 0 = flat color, 1 = full sun shading (lit top, darker base). */
  shading: number;
  /** Overall light multiplier. */
  brightness: number;
  /** 0..1 peak opacity. */
  opacity: number;
  /**
   * Painted structure: CLOUD_MASK_RES² hex digits (0 = no cloud, f = full),
   * row 0 = north (-z). Empty = clouds everywhere. The map covers one tile
   * of the layer and repeats.
   */
  mask: string;
};

export const DEFAULT_CLOUD_STYLE: Cloud3dStyle = {
  standalone: false,
  size: 1,
  count: 1,
  thickness: 1,
  color: "#ffffff",
  shadeColor: "#d6dce6",
  shading: 1,
  brightness: 1,
  opacity: 1,
  mask: "",
};

/** One of the user's own cloud layers (MOLNLAGER). */
export type CustomCloudLayer = Cloud3dStyle & {
  id: string;
  on: boolean;
  /** Meters above the water surface (negative = under it). */
  altitude: number;
  /** Draw a flat cloud sheet at the altitude. */
  flat: boolean;
  /** Draw 3D puffs at the altitude. */
  puffs: boolean;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const color = (v: unknown, fallback: string) =>
  typeof v === "string" && HEX_COLOR.test(v) ? v.toLowerCase() : fallback;

/** A mask string of the right length and alphabet, or "" (no mask). */
export function sanitizeMask(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.toLowerCase();
  if (s.length !== CLOUD_MASK_RES * CLOUD_MASK_RES || !/^[0-9a-f]+$/.test(s)) return "";
  return s;
}

/** Fills in and clamps whatever a save, preset or link holds. */
export function sanitizeCloudStyle(
  raw: unknown,
  base: Cloud3dStyle = DEFAULT_CLOUD_STYLE,
): Cloud3dStyle {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    standalone: bool(o.standalone, base.standalone),
    size: clamp(num(o.size, base.size), ...CLOUD_SIZE_RANGE),
    count: clamp(num(o.count, base.count), ...CLOUD_COUNT_RANGE),
    thickness: clamp(num(o.thickness, base.thickness), ...CLOUD_THICKNESS_RANGE),
    color: color(o.color, base.color),
    shadeColor: color(o.shadeColor, base.shadeColor),
    shading: clamp(num(o.shading, base.shading), 0, 1),
    brightness: clamp(num(o.brightness, base.brightness), ...CLOUD_BRIGHTNESS_RANGE),
    opacity: clamp(num(o.opacity, base.opacity), 0, 1),
    mask: o.mask === undefined ? base.mask : sanitizeMask(o.mask),
  };
}

export function newCloudLayerId() {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** A new own layer: above the highest one (or at 2 km), flat sheet + puffs. */
export function makeCustomCloudLayer(layers: readonly CustomCloudLayer[]): CustomCloudLayer {
  const top = layers.reduce((m, l) => Math.max(m, l.altitude), -Infinity);
  return {
    ...DEFAULT_CLOUD_STYLE,
    standalone: true,
    id: newCloudLayerId(),
    on: true,
    altitude: Number.isFinite(top)
      ? Math.min(CLOUD_ALTITUDE_RANGE[1], Math.max(0, top) + 500)
      : 2000,
    flat: true,
    puffs: true,
  };
}

export function sanitizeCustomCloudLayers(raw: unknown): CustomCloudLayer[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomCloudLayer[] = [];
  const seen = new Set<string>();
  for (const l of raw) {
    if (!l || typeof l !== "object" || out.length >= CLOUD_MAX_LAYERS) continue;
    const o = l as Record<string, unknown>;
    let id = typeof o.id === "string" && o.id ? o.id : newCloudLayerId();
    if (seen.has(id)) id = newCloudLayerId();
    seen.add(id);
    out.push({
      ...sanitizeCloudStyle(o, { ...DEFAULT_CLOUD_STYLE, standalone: true }),
      id,
      on: bool(o.on, true),
      altitude: clamp(num(o.altitude, 2000), ...CLOUD_ALTITUDE_RANGE),
      flat: bool(o.flat, true),
      puffs: bool(o.puffs, true),
    });
  }
  return out;
}

/** Mask string → one 0..1 value per cell (all 1 when there is no mask). */
export function decodeMask(mask: string): Float32Array {
  const n = CLOUD_MASK_RES * CLOUD_MASK_RES;
  const out = new Float32Array(n);
  const s = sanitizeMask(mask);
  if (!s) {
    out.fill(1);
    return out;
  }
  for (let i = 0; i < n; i++) out[i] = parseInt(s[i], 16) / CLOUD_MASK_MAX;
  return out;
}

/** 0..1 values → mask string. */
export function encodeMask(cells: ArrayLike<number>): string {
  let s = "";
  for (let i = 0; i < CLOUD_MASK_RES * CLOUD_MASK_RES; i++) {
    const v = Math.round(clamp(num(cells[i], 0), 0, 1) * CLOUD_MASK_MAX);
    s += v.toString(16);
  }
  return s;
}

/** A soft random blob map, for the editor's RANDOM button. */
export function randomMask(seed = Math.random() * 1e9): string {
  const R = CLOUD_MASK_RES;
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const cells = new Float32Array(R * R);
  const blobs = 6 + Math.floor(rand() * 6);
  for (let b = 0; b < blobs; b++) {
    const cx = rand() * R;
    const cy = rand() * R;
    const r = 2 + rand() * 6;
    for (let y = 0; y < R; y++) {
      for (let x = 0; x < R; x++) {
        // Wrapped distance so blobs tile seamlessly.
        let dx = Math.abs(x + 0.5 - cx);
        let dy = Math.abs(y + 0.5 - cy);
        dx = Math.min(dx, R - dx);
        dy = Math.min(dy, R - dy);
        const k = 1 - Math.hypot(dx, dy) / r;
        if (k > 0) cells[y * R + x] = Math.min(1, cells[y * R + x] + k * 1.4);
      }
    }
  }
  return encodeMask(cells);
}

/**
 * Paints one round brush dab into `cells` (in place). `value` is the target
 * (1 = paint cloud, 0 = erase), `strength` how far toward it the center goes.
 * Wraps at the edges, like the tile the map covers.
 */
export function paintMask(
  cells: Float32Array,
  cx: number,
  cy: number,
  radius: number,
  value: number,
  strength: number,
) {
  const R = CLOUD_MASK_RES;
  const r = Math.max(0.5, radius);
  const reach = Math.ceil(r);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const x = Math.floor(cx) + dx;
      const y = Math.floor(cy) + dy;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      const k = strength * (1 - (d / r) * (d / r));
      const i = (((y % R) + R) % R) * R + (((x % R) + R) % R);
      cells[i] += (value - cells[i]) * clamp(k, 0, 1);
    }
  }
}
