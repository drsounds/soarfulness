import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  evaluateMoveCurve,
  MOVE_CURVE_MAX_POINTS,
  MOVE_CURVE_MAX_Y,
  MOVE_CURVE_MIN_GAP,
  sanitizeMoveCurve,
  type MoveCurvePoint,
} from "./moveCurve";

// MOVEMENT WAVES' curve editor: movement along x (standing still → full
// speed), the multiplier of the wave dial up y (×0 … ×4, ×1 dashed). Drag a
// point to move it (the end points slide up and down only), double-click
// (double-tap) empty space to add a point and a point to remove it. The
// yellow line and dot show how much you move right now.

const W = 320;
const H = 150;
const PAD_L = 32;
const PAD_R = 10;
const PAD_Y = 12;
const DOUBLE_TAP_MS = 320;

const toSx = (x: number) => PAD_L + x * (W - PAD_L - PAD_R);
const toSy = (y: number) => PAD_Y + (1 - y / MOVE_CURVE_MAX_Y) * (H - 2 * PAD_Y);
const fromSx = (sx: number) => (sx - PAD_L) / (W - PAD_L - PAD_R);
const fromSy = (sy: number) => (1 - (sy - PAD_Y) / (H - 2 * PAD_Y)) * MOVE_CURVE_MAX_Y;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export function MoveCurveEditor({
  points,
  fallback,
  onChange,
  level,
  color,
  ariaLabel,
  mirrored = false,
}: {
  points: MoveCurvePoint[];
  /** The default curve (sanitize fallback). */
  fallback: MoveCurvePoint[];
  onChange: (points: MoveCurvePoint[]) => void;
  /** Movement right now, 0..1, or null to hide the marker. */
  level: number | null;
  color: string;
  ariaLabel: string;
  /**
   * Draw movement from right to left (full speed → standing still), for the
   * SLOWDOWN curves: reading left to right then follows a slowdown as it
   * happens. Only the drawing is mirrored; the points keep x = movement.
   */
  mirrored?: boolean;
}) {
  const { t } = useTranslation();
  const sx = (x: number) => toSx(mirrored ? 1 - x : x);
  const fx = (s: number) => (mirrored ? 1 - fromSx(s) : fromSx(s));
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const pts = useMemo(() => sanitizeMoveCurve(points, fallback), [points, fallback]);

  const path = useMemo(() => {
    const steps = 120;
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      d += `${i === 0 ? "M" : "L"}${sx(x).toFixed(1)},${toSy(evaluateMoveCurve(pts, x)).toFixed(1)}`;
    }
    return d;
  }, [pts]);

  const local = (e: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    return {
      x: fx(((e.clientX - r.left) / r.width) * W),
      y: fromSy(((e.clientY - r.top) / r.height) * H),
    };
  };

  const commit = (next: MoveCurvePoint[]) => onChange(sanitizeMoveCurve(next, fallback));

  const hitPoint = (x: number, y: number) => {
    const svg = svgRef.current;
    const scale = svg ? W / Math.max(1, svg.getBoundingClientRect().width) : 1;
    const radius = 14 * scale;
    let best = -1;
    let bestD = Infinity;
    pts.forEach((p, i) => {
      const d = Math.hypot(sx(p.x) - sx(x), toSy(p.y) - toSy(y));
      if (d < radius && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const { x, y } = local(e);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const now = performance.now();
    const last = lastTapRef.current;
    const isDouble =
      last && now - last.at < DOUBLE_TAP_MS && Math.hypot(last.x - x, (last.y - y) / 4) < 0.06;
    lastTapRef.current = { at: now, x, y };
    const pi = hitPoint(x, y);
    if (isDouble) {
      lastTapRef.current = null;
      dragRef.current = null;
      if (pi > 0 && pi < pts.length - 1) {
        commit(pts.filter((_, i) => i !== pi));
        setActive(null);
      } else if (pi < 0 && pts.length < MOVE_CURVE_MAX_POINTS) {
        const nx = clamp(x, MOVE_CURVE_MIN_GAP, 1 - MOVE_CURVE_MIN_GAP);
        if (!pts.some((p) => Math.abs(p.x - nx) < MOVE_CURVE_MIN_GAP)) {
          commit([...pts, { x: round2(nx), y: round2(clamp(y, 0, MOVE_CURVE_MAX_Y)) }]);
        }
      }
      return;
    }
    dragRef.current = pi >= 0 ? pi : null;
    setActive(pi >= 0 ? pi : null);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const i = dragRef.current;
    if (i === null) return;
    const { x, y } = local(e);
    const end = i === 0 || i === pts.length - 1;
    const lo = i === 0 ? 0 : pts[i - 1].x + MOVE_CURVE_MIN_GAP;
    const hi = i === pts.length - 1 ? 1 : pts[i + 1].x - MOVE_CURVE_MIN_GAP;
    commit(
      pts.map((p, j) =>
        j === i
          ? {
              x: end ? p.x : round2(clamp(x, lo, hi)),
              y: round2(clamp(y, 0, MOVE_CURVE_MAX_Y)),
            }
          : p,
      ),
    );
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const lv = level === null ? null : clamp(level, 0, 1);
  const lvY = lv === null ? 0 : evaluateMoveCurve(pts, lv);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={ariaLabel}
      className="ui-ink w-full select-none rounded-2xl border ui-line-1 ui-surface backdrop-blur-md"
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {[0.25, 0.5, 0.75].map((gx) => (
        <line
          key={`v${gx}`}
          x1={sx(gx)}
          x2={sx(gx)}
          y1={PAD_Y}
          y2={H - PAD_Y}
          stroke="currentColor"
          strokeOpacity={gx === 0.5 ? 0.16 : 0.07}
        />
      ))}
      {[0, 2, 3, 4].map((gy) => (
        <g key={`h${gy}`}>
          <line
            x1={PAD_L}
            x2={W - PAD_R}
            y1={toSy(gy)}
            y2={toSy(gy)}
            stroke="currentColor"
            strokeOpacity={gy === 0 ? 0.25 : 0.08}
          />
          <text
            x={PAD_L - 4}
            y={toSy(gy) + 3}
            fontSize={8}
            fill="currentColor"
            opacity={0.5}
            textAnchor="end"
          >
            ×{gy}
          </text>
        </g>
      ))}
      {/* ×1 = the dial as set. */}
      <line
        x1={PAD_L}
        x2={W - PAD_R}
        y1={toSy(1)}
        y2={toSy(1)}
        stroke="currentColor"
        strokeOpacity={0.35}
        strokeDasharray="4 4"
      />
      <text
        x={PAD_L - 4}
        y={toSy(1) + 3}
        fontSize={8}
        fill="currentColor"
        opacity={0.7}
        textAnchor="end"
      >
        ×1
      </text>
      <path
        d={`${path}L${sx(1)},${toSy(0)}L${sx(0)},${toSy(0)}Z`}
        fill={color}
        fillOpacity={0.14}
      />
      <path d={path} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
      {lv !== null && (
        <>
          <line
            x1={sx(lv)}
            x2={sx(lv)}
            y1={PAD_Y}
            y2={H - PAD_Y}
            stroke="#fde68a"
            strokeOpacity={0.7}
            strokeWidth={1}
          />
          <circle cx={sx(lv)} cy={toSy(lvY)} r={3.5} fill="#fde68a" />
        </>
      )}
      {pts.map((p, i) => (
        <circle
          key={`p${i}`}
          cx={sx(p.x)}
          cy={toSy(p.y)}
          r={active === i ? 6.5 : 5}
          fill={active === i ? "#fde68a" : "#f8fafc"}
          stroke="#0f172a"
          strokeWidth={1.4}
        />
      ))}
      <text
        x={sx(0)}
        y={H - 2}
        fontSize={8}
        fill="currentColor"
        opacity={0.55}
        textAnchor={mirrored ? "end" : "start"}
      >
        {t("dial.roaming.curveStill")}
      </text>
      <text
        x={sx(1)}
        y={H - 2}
        fontSize={8}
        fill="currentColor"
        opacity={0.55}
        textAnchor={mirrored ? "start" : "end"}
      >
        {t("dial.roaming.curveFull")}
      </text>
    </svg>
  );
}
