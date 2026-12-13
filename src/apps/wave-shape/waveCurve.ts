import { WAVE_SHAPE_SINE, type WaveShapeInterp, type WaveShapePoint } from "./settings";

// VÅGKURVA curve maths, shared by the editor, the JS buoyancy (waveHeight()
// in routes/index.tsx) and the ocean vertex shader (through the lookup table
// WaveShapeRuntime uploads). The curve is one wave period, x 0..1, and wraps:
// the first point is pinned to x = 0 and the curve returns to its height at
// x = 1, so crest follows crest with no seam.

/** Samples per period in the lookup table. Keep in sync with the shader (uShapeLut). */
export const WAVE_SHAPE_LUT_SIZE = 128;
export const WAVE_SHAPE_MAX_POINTS = 24;
/** Closest two points may sit in x, so no segment gets a zero width. */
export const WAVE_SHAPE_MIN_GAP = 0.01;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

/**
 * Cleans a saved or edited point list: finite numbers in range, sorted, the
 * first point at x = 0, points at least WAVE_SHAPE_MIN_GAP apart, 2 to
 * WAVE_SHAPE_MAX_POINTS points. Anything unusable falls back to a sine.
 */
export function sanitizeWaveShapePoints(raw: unknown): WaveShapePoint[] {
  if (!Array.isArray(raw)) return WAVE_SHAPE_SINE.map((p) => ({ ...p }));
  const pts: WaveShapePoint[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    pts.push({
      x: clamp(num(o.x, 0), 0, 1 - WAVE_SHAPE_MIN_GAP),
      y: clamp(num(o.y, 0), -1, 1),
      c: clamp(num(o.c, 0), -1, 1),
    });
  }
  pts.sort((a, b) => a.x - b.x);
  const out: WaveShapePoint[] = [];
  for (const p of pts) {
    if (out.length === 0) {
      out.push({ ...p, x: 0 });
      continue;
    }
    if (p.x - out[out.length - 1].x < WAVE_SHAPE_MIN_GAP) continue;
    if (p.x > 1 - WAVE_SHAPE_MIN_GAP) continue;
    out.push(p);
    if (out.length >= WAVE_SHAPE_MAX_POINTS) break;
  }
  if (out.length < 2) return WAVE_SHAPE_SINE.map((q) => ({ ...q }));
  return out;
}

/**
 * Bent 0..1 → 0..1 ramp for "curve" segments: c = 0 is straight, c > 0
 * starts slow and ends fast, c < 0 the opposite (like a synth envelope's
 * curve handle).
 */
export function bendRamp(u: number, c: number): number {
  const k = c * 6;
  if (Math.abs(k) < 1e-4) return u;
  return (Math.exp(k * u) - 1) / (Math.exp(k) - 1);
}

/**
 * Periodic tangents for the "smooth" interpolation (Fritsch-Carlson style,
 * so the curve never overshoots past a point: a crest you draw at 0.8 stays
 * at 0.8, and flat runs stay flat).
 */
function smoothTangents(pts: WaveShapePoint[]): number[] {
  const n = pts.length;
  const xs = (i: number) => pts[((i % n) + n) % n].x + Math.floor(i / n);
  const ys = (i: number) => pts[((i % n) + n) % n].y;
  const secant = (i: number) => (ys(i + 1) - ys(i)) / (xs(i + 1) - xs(i));
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    const d0 = secant(i - 1);
    const d1 = secant(i);
    if (d0 * d1 <= 0) {
      m.push(0);
      continue;
    }
    // Weighted harmonic mean (Fritsch-Butland), raised 1.5x so the default
    // four points round into a near-sine instead of a flattened one, and
    // capped at 3x the smaller secant (the Fritsch-Carlson bound), which
    // keeps every segment monotone: no overshoot past a point.
    const h0 = xs(i) - xs(i - 1);
    const h1 = xs(i + 1) - xs(i);
    const w0 = 2 * h1 + h0;
    const w1 = h1 + 2 * h0;
    const fb = (w0 + w1) / (w0 / d0 + w1 / d1);
    const cap = 3 * Math.min(Math.abs(d0), Math.abs(d1));
    m.push(Math.sign(fb) * Math.min(Math.abs(fb) * 1.5, cap));
  }
  return m;
}

/** Height of the curve at x (any real number; wraps every 1). */
export function evaluateWaveShape(
  pts: WaveShapePoint[],
  interp: WaveShapeInterp,
  x: number,
  tangents: number[] | null = null,
): number {
  const n = pts.length;
  let u = x - Math.floor(x);
  // Segment i runs from pts[i] to pts[i + 1] (the last wraps to pts[0] at x = 1).
  let i = n - 1;
  for (let j = 0; j < n - 1; j++) {
    if (u < pts[j + 1].x) {
      i = j;
      break;
    }
  }
  const a = pts[i];
  const b = i + 1 < n ? pts[i + 1] : { x: 1, y: pts[0].y, c: 0 };
  const h = b.x - a.x;
  if (h <= 0) return a.y;
  u = (u - a.x) / h;
  if (interp === "curve") return a.y + (b.y - a.y) * bendRamp(u, a.c);
  const m = tangents ?? smoothTangents(pts);
  const m0 = m[i] * h;
  const m1 = m[(i + 1) % n] * h;
  const u2 = u * u,
    u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * a.y + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b.y + (u3 - u2) * m1
  );
}

/**
 * The lookup table the water and the buoyancy actually use: one period in
 * WAVE_SHAPE_LUT_SIZE samples, with the curve's average removed so drawing
 * a tall crest doesn't lift the whole sea (the mean water level stays put,
 * like it does for SPETS).
 */
export function buildWaveShapeLut(
  pts: WaveShapePoint[],
  interp: WaveShapeInterp,
  out: Float32Array = new Float32Array(WAVE_SHAPE_LUT_SIZE),
): Float32Array {
  const clean = sanitizeWaveShapePoints(pts);
  const tangents = interp === "smooth" ? smoothTangents(clean) : null;
  const n = out.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = evaluateWaveShape(clean, interp, i / n, tangents);
    out[i] = v;
    sum += v;
  }
  const mean = sum / n;
  for (let i = 0; i < n; i++) out[i] -= mean;
  return out;
}

/**
 * Samples the table at a wave phase in radians, the same convention as
 * sin(theta): theta = 0 is x = 0, theta = 2π one period later. Linear
 * between samples, exactly like the shader's lookup, so the camera floats
 * on the surface that is drawn.
 */
export function sampleWaveShapeLut(lut: Float32Array, theta: number): number {
  const n = lut.length;
  let f = (theta / (Math.PI * 2)) * n;
  f -= Math.floor(f / n) * n;
  const i0 = Math.floor(f);
  const i1 = i0 + 1 >= n ? 0 : i0 + 1;
  const w = f - i0;
  return lut[i0 % n] * (1 - w) + lut[i1] * w;
}

/** Ready-made shapes for the editor's preset buttons. */
export const WAVE_SHAPE_PRESETS: {
  id: string;
  points: WaveShapePoint[];
  interp: WaveShapeInterp;
}[] = [
  { id: "sine", points: WAVE_SHAPE_SINE, interp: "smooth" },
  {
    // Narrow crest, long flat trough: a swell's typical profile.
    id: "swell",
    points: [
      { x: 0, y: -0.55, c: 0 },
      { x: 0.3, y: -0.35, c: 0 },
      { x: 0.42, y: 0.4, c: 0 },
      { x: 0.5, y: 1, c: 0 },
      { x: 0.58, y: 0.4, c: 0 },
      { x: 0.7, y: -0.35, c: 0 },
    ],
    interp: "smooth",
  },
  {
    // Slow rise, quick drop (a fixed point climbs for most of the period).
    id: "saw",
    points: [
      { x: 0, y: -1, c: 0 },
      { x: 0.8, y: 1, c: -0.25 },
    ],
    interp: "curve",
  },
  {
    id: "triangle",
    points: [
      { x: 0, y: 0, c: 0 },
      { x: 0.25, y: 1, c: 0 },
      { x: 0.75, y: -1, c: 0 },
    ],
    interp: "curve",
  },
  {
    // Long plateaus joined by rounded steps.
    id: "square",
    points: [
      { x: 0, y: -0.9, c: 0 },
      { x: 0.1, y: 0.9, c: 0 },
      { x: 0.5, y: 0.9, c: 0 },
      { x: 0.6, y: -0.9, c: 0 },
    ],
    interp: "smooth",
  },
  {
    // Two crests per period, the second smaller.
    id: "double",
    points: [
      { x: 0, y: 0, c: 0 },
      { x: 0.2, y: 1, c: 0 },
      { x: 0.4, y: -0.3, c: 0 },
      { x: 0.6, y: 0.5, c: 0 },
      { x: 0.8, y: -0.8, c: 0 },
    ],
    interp: "smooth",
  },
];
