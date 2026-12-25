// ROAMING → MOVEMENT WAVES: the curves that turn how fast you move into how
// high and how fast the waves run. x = movement (0 = standing still, 1 = full
// intensity at full gait speed), y = multiplier of the WAVE height or WAVE
// SPEED dial (1 = unchanged).
//
// The points are joined with a monotone cubic (Fritsch–Carlson), so the curve
// is smooth through every point without overshooting between them: a curve
// drawn rising never dips, and a flat stretch stays flat.

/** One breakpoint: x = movement 0..1, y = multiplier 0..MOVE_CURVE_MAX_Y. */
export type MoveCurvePoint = { x: number; y: number };

export const MOVE_CURVE_MAX_Y = 4;
export const MOVE_CURVE_MAX_POINTS = 8;
export const MOVE_CURVE_MIN_GAP = 0.03;

/** Waves grow to twice the WAVE height at full movement. */
export const DEFAULT_WAVE_HEIGHT_CURVE: MoveCurvePoint[] = [
  { x: 0, y: 1 },
  { x: 0.5, y: 1.35 },
  { x: 1, y: 2 },
];

/** Waves run up to one and a half times faster at full movement. */
export const DEFAULT_WAVE_SPEED_CURVE: MoveCurvePoint[] = [
  { x: 0, y: 1 },
  { x: 1, y: 1.5 },
];

/**
 * SLOWDOWN (retardation) curves, used while movement is falling: the same
 * ends as the curves above, but bowed up, so the waves keep most of their
 * height and pace through the first part of a slowdown and settle at the end,
 * like the water around you after you stop swimming or treading water.
 */
export const DEFAULT_WAVE_HEIGHT_SLOW_CURVE: MoveCurvePoint[] = [
  { x: 0, y: 1 },
  { x: 0.25, y: 1.45 },
  { x: 0.6, y: 1.85 },
  { x: 1, y: 2 },
];

export const DEFAULT_WAVE_SPEED_SLOW_CURVE: MoveCurvePoint[] = [
  { x: 0, y: 1 },
  { x: 0.3, y: 1.25 },
  { x: 1, y: 1.5 },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * A usable curve from anything (stored settings, share links, the editor):
 * 2..MAX points sorted by x, the first pinned at x = 0 and the last at x = 1,
 * neighbours at least MIN_GAP apart, y within 0..MAX_Y. Falls back to
 * `fallback` when nothing usable is left.
 */
export function sanitizeMoveCurve(
  v: unknown,
  fallback: MoveCurvePoint[] = DEFAULT_WAVE_HEIGHT_CURVE,
): MoveCurvePoint[] {
  if (!Array.isArray(v)) return fallback.map((p) => ({ ...p }));
  const pts: MoveCurvePoint[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const x = Number((raw as { x?: unknown }).x);
    const y = Number((raw as { y?: unknown }).y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    pts.push({ x: round3(clamp(x, 0, 1)), y: round3(clamp(y, 0, MOVE_CURVE_MAX_Y)) });
  }
  pts.sort((a, b) => a.x - b.x);
  const out: MoveCurvePoint[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && p.x - prev.x < MOVE_CURVE_MIN_GAP) continue;
    out.push(p);
  }
  if (out.length === 0) return fallback.map((p) => ({ ...p }));
  if (out.length === 1)
    return [
      { x: 0, y: out[0].y },
      { x: 1, y: out[0].y },
    ];
  out[0] = { ...out[0], x: 0 };
  // Pin the last point to the right edge; drop any that would crowd it.
  while (out.length > 2 && 1 - out[out.length - 2].x < MOVE_CURVE_MIN_GAP) {
    out.splice(out.length - 2, 1);
  }
  out[out.length - 1] = { ...out[out.length - 1], x: 1 };
  if (out.length > MOVE_CURVE_MAX_POINTS) {
    const last = out[out.length - 1];
    out.length = MOVE_CURVE_MAX_POINTS - 1;
    out.push(last);
  }
  return out;
}

/** Fritsch–Carlson tangents for a monotone cubic through `pts` (sorted, ≥ 2). */
function tangents(pts: MoveCurvePoint[]): number[] {
  const n = pts.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    d.push((pts[i + 1].y - pts[i].y) / Math.max(1e-6, pts[i + 1].x - pts[i].x));
  }
  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}

/**
 * The multiplier at movement `x` (clamped to 0..1). `pts` must already be
 * sanitized (sorted, first at 0, last at 1).
 */
export function evaluateMoveCurve(pts: MoveCurvePoint[], x: number): number {
  if (pts.length === 0) return 1;
  if (pts.length === 1) return pts[0].y;
  const xx = clamp(Number.isFinite(x) ? x : 0, 0, 1);
  let i = 0;
  while (i < pts.length - 2 && xx > pts[i + 1].x) i++;
  const a = pts[i];
  const b = pts[i + 1];
  const h = Math.max(1e-6, b.x - a.x);
  const t = clamp((xx - a.x) / h, 0, 1);
  const m = tangents(pts);
  const t2 = t * t;
  const t3 = t2 * t;
  const y =
    (2 * t3 - 3 * t2 + 1) * a.y +
    (t3 - 2 * t2 + t) * h * m[i] +
    (-2 * t3 + 3 * t2) * b.y +
    (t3 - t2) * h * m[i + 1];
  return clamp(y, 0, MOVE_CURVE_MAX_Y);
}
