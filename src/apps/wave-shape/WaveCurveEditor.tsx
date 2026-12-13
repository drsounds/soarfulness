import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from "react";
import { useTranslation } from "react-i18next";
import type { WaveShapeInterp, WaveShapePoint } from "./settings";
import {
  bendRamp,
  buildWaveShapeLut,
  evaluateWaveShape,
  sanitizeWaveShapePoints,
  WAVE_SHAPE_MAX_POINTS,
  WAVE_SHAPE_MIN_GAP,
} from "./waveCurve";

// VÅGKURVA's editor: one wave period drawn like a synth's LFO/envelope
// editor. Drag a point to move it, double-click (double-tap) empty space to
// add one and a point to remove it, drag a segment's middle handle up/down
// to bend it ("curve" mode), or switch to DRAW and paint the shape freehand.
// The first point is pinned to the left edge and the curve wraps back to its
// height on the right edge, so one crest flows into the next.

const W = 320;
const H = 168;
const PAD_X = 10;
const PAD_Y = 14;
const DRAW_BINS = 16;
const DOUBLE_TAP_MS = 320;

const toSx = (x: number) => PAD_X + x * (W - 2 * PAD_X);
const toSy = (y: number) => PAD_Y + ((1 - y) / 2) * (H - 2 * PAD_Y);
const fromSx = (sx: number) => (sx - PAD_X) / (W - 2 * PAD_X);
const fromSy = (sy: number) => 1 - ((sy - PAD_Y) / (H - 2 * PAD_Y)) * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;

type Drag =
  | { kind: "point"; index: number }
  | { kind: "bend"; index: number; startY: number; startC: number }
  | { kind: "draw"; bins: number[]; touched: boolean[]; last: { i: number; y: number } | null };

export function WaveCurveEditor({
  points,
  interp,
  onChange,
}: {
  points: WaveShapePoint[];
  interp: WaveShapeInterp;
  onChange: (points: WaveShapePoint[]) => void;
}) {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [drawPreview, setDrawPreview] = useState<number[] | null>(null);
  const pts = useMemo(() => sanitizeWaveShapePoints(points), [points]);

  // The curve as drawn, plus the water's mean level (the table the water
  // uses has the average removed, so this dashed line is where the sea sits).
  const { path, meanY } = useMemo(() => {
    const steps = 160;
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      const y = clamp(evaluateWaveShape(pts, interp, x), -1.2, 1.2);
      d += `${i === 0 ? "M" : "L"}${toSx(x).toFixed(1)},${toSy(y).toFixed(1)}`;
    }
    const lut = buildWaveShapeLut(pts, interp);
    const mean = evaluateWaveShape(pts, interp, 0) - lut[0];
    return { path: d, meanY: mean };
  }, [pts, interp]);

  const drawPath = useMemo(() => {
    if (!drawPreview) return null;
    return drawPreview
      .map((y, i) => `${i === 0 ? "M" : "L"}${toSx(i / DRAW_BINS)},${toSy(y)}`)
      .concat(`L${toSx(1)},${toSy(drawPreview[0])}`)
      .join("");
  }, [drawPreview]);

  const local = (e: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const sy = ((e.clientY - r.top) / r.height) * H;
    return { x: fromSx(sx), y: fromSy(sy) };
  };

  const commit = (next: WaveShapePoint[]) => onChange(sanitizeWaveShapePoints(next));

  const hitPoint = (x: number, y: number) => {
    const svg = svgRef.current;
    const scale = svg ? W / Math.max(1, svg.getBoundingClientRect().width) : 1;
    const radius = 14 * scale;
    let best = -1;
    let bestD = Infinity;
    pts.forEach((p, i) => {
      const d = Math.hypot(toSx(p.x) - toSx(x), toSy(p.y) - toSy(y));
      if (d < radius && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  };

  const segEnd = (i: number) => (i + 1 < pts.length ? pts[i + 1] : { x: 1, y: pts[0].y, c: 0 });
  const handlePos = (i: number) => {
    const a = pts[i];
    const b = segEnd(i);
    return { x: (a.x + b.x) / 2, y: a.y + (b.y - a.y) * bendRamp(0.5, a.c) };
  };
  const hitHandle = (x: number, y: number) => {
    if (interp !== "curve") return -1;
    for (let i = 0; i < pts.length; i++) {
      const h = handlePos(i);
      if (Math.hypot(toSx(h.x) - toSx(x), toSy(h.y) - toSy(y)) < 11) return i;
    }
    return -1;
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const { x, y } = local(e);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (drawMode) {
      const bins = Array.from({ length: DRAW_BINS }, (_, i) =>
        clamp(evaluateWaveShape(pts, interp, i / DRAW_BINS), -1, 1),
      );
      const touched = bins.map(() => false);
      dragRef.current = { kind: "draw", bins, touched, last: null };
      paint(x, y);
      return;
    }
    const now = performance.now();
    const last = lastTapRef.current;
    const isDouble =
      last && now - last.at < DOUBLE_TAP_MS && Math.hypot(last.x - x, last.y - y) < 0.06;
    lastTapRef.current = { at: now, x, y };
    const pi = hitPoint(x, y);
    if (isDouble) {
      lastTapRef.current = null;
      dragRef.current = null;
      if (pi > 0 && pts.length > 2) {
        commit(pts.filter((_, i) => i !== pi));
        setActive(null);
      } else if (pi < 0 && pts.length < WAVE_SHAPE_MAX_POINTS) {
        const nx = clamp(x, WAVE_SHAPE_MIN_GAP, 1 - WAVE_SHAPE_MIN_GAP);
        const tooClose = pts.some((p) => Math.abs(p.x - nx) < WAVE_SHAPE_MIN_GAP);
        if (!tooClose) commit([...pts, { x: round3(nx), y: round3(clamp(y, -1, 1)), c: 0 }]);
      }
      return;
    }
    if (pi >= 0) {
      dragRef.current = { kind: "point", index: pi };
      setActive(pi);
      return;
    }
    const hi = hitHandle(x, y);
    if (hi >= 0) {
      dragRef.current = { kind: "bend", index: hi, startY: y, startC: pts[hi].c };
      setActive(null);
      return;
    }
    dragRef.current = null;
    setActive(null);
  };

  // DRAW mode: each sixteenth of the period takes the height the pen passed
  // through; untouched sixteenths keep the old curve's height.
  const paint = (x: number, y: number) => {
    const d = dragRef.current;
    if (!d || d.kind !== "draw") return;
    const bin = clamp(Math.round(x * DRAW_BINS), 0, DRAW_BINS);
    const yy = round3(clamp(y, -1, 1));
    // Fill every sixteenth between the last sample and this one, so a fast
    // stroke doesn't leave gaps.
    const from = d.last ?? { i: bin, y: yy };
    const steps = Math.abs(bin - from.i);
    for (let s = 0; s <= steps; s++) {
      const b = steps === 0 ? bin : from.i + Math.sign(bin - from.i) * s;
      const v = steps === 0 ? yy : from.y + ((yy - from.y) * s) / steps;
      d.bins[b % DRAW_BINS] = round3(v);
      d.touched[b % DRAW_BINS] = true;
    }
    d.last = { i: bin, y: yy };
    setDrawPreview([...d.bins]);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const { x, y } = local(e);
    if (d.kind === "draw") {
      paint(x, y);
      return;
    }
    if (d.kind === "point") {
      const i = d.index;
      const lo = i === 0 ? 0 : pts[i - 1].x + WAVE_SHAPE_MIN_GAP;
      const hi =
        i === 0
          ? 0
          : i + 1 < pts.length
            ? pts[i + 1].x - WAVE_SHAPE_MIN_GAP
            : 1 - WAVE_SHAPE_MIN_GAP;
      const next = pts.map((p, j) =>
        j === i ? { ...p, x: round3(clamp(x, lo, hi)), y: round3(clamp(y, -1, 1)) } : p,
      );
      commit(next);
      return;
    }
    // Bend: dragging up pulls the segment's middle up, whichever way it slopes.
    const a = pts[d.index];
    const b = segEnd(d.index);
    const dir = b.y >= a.y ? -1 : 1;
    const c = round3(clamp(d.startC + (y - d.startY) * 1.4 * dir, -1, 1));
    commit(pts.map((p, j) => (j === d.index ? { ...p, c } : p)));
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d?.kind === "draw") {
      setDrawPreview(null);
      if (d.touched.some(Boolean)) {
        commit(d.bins.map((y, i) => ({ x: i / DRAW_BINS, y, c: 0 })));
      }
    }
  };

  const grid: ReactElement[] = [];
  for (let i = 1; i < 8; i++) {
    const sx = toSx(i / 8);
    grid.push(
      <line
        key={`v${i}`}
        x1={sx}
        x2={sx}
        y1={PAD_Y}
        y2={H - PAD_Y}
        stroke="currentColor"
        strokeOpacity={i % 2 === 0 ? 0.16 : 0.07}
        strokeWidth={1}
      />,
    );
  }
  for (const gy of [-1, -0.5, 0.5, 1]) {
    grid.push(
      <line
        key={`h${gy}`}
        x1={PAD_X}
        x2={W - PAD_X}
        y1={toSy(gy)}
        y2={toSy(gy)}
        stroke="currentColor"
        strokeOpacity={Math.abs(gy) === 1 ? 0.16 : 0.07}
        strokeWidth={1}
      />,
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t("waveShape.editorAria")}
        className="ui-ink w-full select-none rounded-2xl border ui-line-1 ui-surface backdrop-blur-md"
        style={{ touchAction: "none", cursor: drawMode ? "crosshair" : "default" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {grid}
        <line
          x1={PAD_X}
          x2={W - PAD_X}
          y1={toSy(0)}
          y2={toSy(0)}
          stroke="currentColor"
          strokeOpacity={0.25}
          strokeWidth={1}
        />
        <line
          x1={PAD_X}
          x2={W - PAD_X}
          y1={toSy(meanY)}
          y2={toSy(meanY)}
          stroke="#7dd3fc"
          strokeOpacity={0.7}
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <path
          d={`${path}L${toSx(1)},${H - PAD_Y}L${toSx(0)},${H - PAD_Y}Z`}
          fill="#38bdf8"
          fillOpacity={0.16}
        />
        <path
          d={path}
          fill="none"
          stroke="#7dd3fc"
          strokeWidth={2.2}
          strokeLinejoin="round"
          opacity={drawPath ? 0.35 : 1}
        />
        {drawPath && (
          <path d={drawPath} fill="none" stroke="#fde68a" strokeWidth={2} strokeDasharray="3 3" />
        )}
        {!drawMode &&
          interp === "curve" &&
          pts.map((_, i) => {
            const h = handlePos(i);
            return (
              <rect
                key={`b${i}`}
                x={toSx(h.x) - 3.5}
                y={toSy(h.y) - 3.5}
                width={7}
                height={7}
                transform={`rotate(45 ${toSx(h.x)} ${toSy(h.y)})`}
                fill="none"
                stroke="#fde68a"
                strokeOpacity={0.9}
                strokeWidth={1.4}
              />
            );
          })}
        {/* The wrap point: the curve returns to the first point's height. */}
        <circle
          cx={toSx(1)}
          cy={toSy(pts[0].y)}
          r={4}
          fill="none"
          stroke="#7dd3fc"
          strokeOpacity={0.5}
          strokeDasharray="2 2"
        />
        {!drawMode &&
          pts.map((p, i) => (
            <circle
              key={`p${i}`}
              cx={toSx(p.x)}
              cy={toSy(p.y)}
              r={active === i ? 6.5 : 5}
              fill={active === i ? "#fde68a" : "#e0f2fe"}
              stroke="#0c4a6e"
              strokeWidth={1.4}
            />
          ))}
        <text x={PAD_X + 2} y={PAD_Y - 4} fontSize={8} fill="currentColor" opacity={0.55}>
          {t("waveShape.crest")}
        </text>
        <text x={PAD_X + 2} y={H - 4} fontSize={8} fill="currentColor" opacity={0.55}>
          {t("waveShape.trough")}
        </text>
        <text
          x={W - PAD_X - 2}
          y={H - 4}
          fontSize={8}
          fill="currentColor"
          opacity={0.55}
          textAnchor="end"
        >
          {t("waveShape.onePeriod")}
        </text>
      </svg>
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[9px] font-light leading-snug tracking-[0.08em] ui-ink-muted">
          {drawMode ? t("waveShape.hintDraw") : t("waveShape.hint")}
        </span>
        <button
          type="button"
          onClick={() => setDrawMode((v) => !v)}
          aria-pressed={drawMode}
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-light tracking-[0.15em] transition active:scale-95 ${
            drawMode ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink-muted"
          }`}
        >
          {t("waveShape.draw")}
        </button>
      </div>
    </div>
  );
}
