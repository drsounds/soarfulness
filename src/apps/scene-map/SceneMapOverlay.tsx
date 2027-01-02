import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  clampView,
  fitView,
  mapImageSize,
  mapToWorld,
  worldToMap,
  yawToMapRotation,
  zoomAt,
  type MapFrame,
  type MapView,
  type XZ,
} from "./mapFrame";

// KARTA: the full-screen scene map. Shows the top-down image of the scene,
// the player (dot + heading), the scene's spawn points and the picked
// target. Drag to pan, pinch or wheel to zoom, tap to pick a spot. With
// confirmation on (default) MOVE HERE moves the player; off, a tap moves
// straight away. Tapping a spawn point picks that exact spot.

export type SceneMapSnapshot = {
  /** Top-down image (null = nothing to draw, or WebGL read-back failed). */
  url: string | null;
  frame: MapFrame;
};

export type SceneMapPin = { id: string; name: string; x: number; z: number; yaw?: number };

type Props = {
  snapshot: SceneMapSnapshot;
  sceneName: string | null;
  spawns: SceneMapPin[];
  confirm: boolean;
  /** Player position + yaw, polled every frame while the map is open. */
  getPlayer: () => { x: number; z: number; yaw: number };
  onMove: (to: XZ & { yaw?: number }) => void;
  onRedraw: () => void;
  onClose: () => void;
};

/** Finger travel (px) below which a press counts as a tap, not a drag. */
const TAP_SLOP = 8;

const btn =
  "pointer-events-auto rounded-full border ui-line-2 ui-surface px-3 py-1.5 text-[10px] font-light tracking-wider ui-ink transition active:scale-95 ui-press disabled:opacity-30";

export function SceneMapOverlay({
  snapshot,
  sceneName,
  spawns,
  confirm,
  getPlayer,
  onMove,
  onRedraw,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const { frame } = snapshot;
  // The map's own pixel space (its aspect matches the frame's).
  const map = mapImageSize(frame, 1000);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ w: 1, h: 1 });
  const [view, setView] = useState<MapView>({ scale: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const fit = Math.min(vp.w / map.w, vp.h / map.h);
  const [target, setTarget] = useState<(XZ & { yaw?: number; name?: string }) | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  // Size the viewport and fit the map whenever it (or the frame) changes.
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const next = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
      setVp(next);
      setView(fitView(next, map));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame.minX, frame.minZ, frame.width, frame.height]);

  // Player marker follows the live pose without re-rendering React.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = playerRef.current;
      if (el) {
        const p = getPlayer();
        const { u, v } = worldToMap(frame, p);
        const s = viewRef.current;
        const x = s.tx + u * map.w * s.scale;
        const y = s.ty + v * map.h * s.scale;
        el.style.transform = `translate(${x}px, ${y}px) rotate(${yawToMapRotation(p.yaw)}rad)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getPlayer, frame, map.w, map.h]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pick = useCallback(
    (to: XZ & { yaw?: number; name?: string }) => {
      if (confirm) setTarget(to);
      else onMove(to);
    },
    [confirm, onMove],
  );

  // --- Pan / pinch / tap -------------------------------------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
    pinchDist: number;
    multi: boolean;
  } | null>(null);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 1) {
      gesture.current = { startX: p.x, startY: p.y, moved: false, pinchDist: 0, multi: false };
    } else if (gesture.current) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.multi = true;
      gesture.current.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!prev || !g) return;
    const p = local(e);
    if (pointers.current.size >= 2) {
      const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId);
      const o = others[0][1];
      const before = { x: (prev.x + o.x) / 2, y: (prev.y + o.y) / 2 };
      const after = { x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 };
      const dist = Math.hypot(p.x - o.x, p.y - o.y);
      const factor = g.pinchDist > 0 ? dist / g.pinchDist : 1;
      g.pinchDist = dist;
      g.moved = true;
      setView((v) => {
        const panned = { ...v, tx: v.tx + after.x - before.x, ty: v.ty + after.y - before.y };
        return zoomAt(panned, factor, after.x, after.y, fit, vp, map);
      });
    } else {
      if (Math.hypot(p.x - g.startX, p.y - g.startY) > TAP_SLOP) g.moved = true;
      if (g.moved) {
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        setView((v) => clampView({ ...v, tx: v.tx + dx, ty: v.ty + dy }, vp, map));
      }
    }
    pointers.current.set(e.pointerId, p);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const had = pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!had || !g) return;
    if (pointers.current.size > 0) return;
    gesture.current = null;
    if (g.moved || g.multi || e.type === "pointercancel") return;
    const p = local(e);
    const s = viewRef.current;
    const u = (p.x - s.tx) / (map.w * s.scale);
    const v = (p.y - s.ty) / (map.h * s.scale);
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    pick(mapToWorld(frame, u, v));
  };

  const onWheel = (e: React.WheelEvent) => {
    const p = local(e);
    const factor = Math.exp(-e.deltaY * 0.0015);
    setView((v) => zoomAt(v, factor, p.x, p.y, fit, vp, map));
  };

  const zoomBy = (factor: number) =>
    setView((v) => zoomAt(v, factor, vp.w / 2, vp.h / 2, fit, vp, map));

  // --- Drawing helpers ----------------------------------------------------
  const toScreen = (p: XZ) => {
    const { u, v } = worldToMap(frame, p);
    return { x: view.tx + u * map.w * view.scale, y: view.ty + v * map.h * view.scale };
  };
  // A scale bar: the round length closest to ~90 px at the current zoom.
  const metresPerPx = frame.width / (map.w * view.scale);
  const bar = (() => {
    const want = 90 * metresPerPx;
    const pow = Math.pow(10, Math.floor(Math.log10(want)));
    const m = [1, 2, 5, 10]
      .map((k) => k * pow)
      .reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
    return { m, px: m / metresPerPx };
  })();
  const fmtM = (m: number) => (m >= 1000 ? `${+(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
  const targetPt = target ? toScreen(target) : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-stretch justify-center bg-black/60 p-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("sceneMap.title")}
    >
      <div
        className="ui-surface-solid flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
          <div className="min-w-0 text-left">
            <p className="ui-ink text-[11px] font-medium tracking-wide">{t("sceneMap.title")}</p>
            <p className="ui-ink-muted truncate text-[10px] font-light">
              {sceneName ?? t("sceneMap.noScene")}
              {" · "}
              {confirm ? t("sceneMap.hintConfirm") : t("sceneMap.hintInstant")}
            </p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button className={btn} onClick={onRedraw} title={t("sceneMap.redrawHint")}>
              {t("sceneMap.redraw")}
            </button>
            <button className={btn} onClick={onClose} aria-label={t("sceneMap.close")}>
              ✕
            </button>
          </div>
        </div>

        <div
          ref={viewportRef}
          className="relative min-h-0 flex-1 cursor-crosshair touch-none overflow-hidden select-none"
          style={{ background: "rgb(12, 40, 60)" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          data-testid="scene-map-viewport"
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              width: map.w,
              height: map.h,
              transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
              background: "rgb(18, 58, 84)",
            }}
          >
            {snapshot.url && (
              <img
                src={snapshot.url}
                alt=""
                draggable={false}
                className="pointer-events-none block h-full w-full"
                style={{ imageRendering: view.scale * (map.w / 1000) > 3 ? "pixelated" : "auto" }}
              />
            )}
            {!snapshot.url && (
              <div className="ui-ink-muted absolute inset-0 flex items-center justify-center text-xs font-light">
                {t("sceneMap.empty")}
              </div>
            )}
          </div>

          {spawns.map((s) => {
            const p = toScreen(s);
            return (
              <button
                key={s.id}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1"
                style={{ left: p.x, top: p.y }}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                onClick={() => pick({ x: s.x, z: s.z, yaw: s.yaw, name: s.name })}
                title={s.name}
                aria-label={t("sceneMap.spawnAria", { name: s.name })}
              >
                <span className="block h-3.5 w-3.5 rounded-full border-2 border-white bg-amber-400 shadow" />
                <span className="rounded bg-black/55 px-1 text-[9px] font-light tracking-wide text-white">
                  {s.name}
                </span>
              </button>
            );
          })}

          {targetPt && (
            <div
              className="pointer-events-none absolute"
              style={{ left: targetPt.x, top: targetPt.y }}
              data-testid="scene-map-target"
            >
              <div className="absolute -top-5 -left-5 h-10 w-10 animate-pulse rounded-full border-2 border-cyan-300" />
              <div className="absolute -top-1 -left-1 h-2 w-2 rounded-full bg-cyan-300" />
            </div>
          )}

          <div
            ref={playerRef}
            className="pointer-events-none absolute top-0 left-0"
            style={{ width: 0, height: 0 }}
          >
            <svg
              viewBox="-12 -14 24 26"
              width="32"
              height="35"
              className="absolute"
              style={{ left: -16, top: -19, overflow: "visible" }}
              aria-hidden="true"
            >
              <path d="M0 -13 L7 4 L0 0 L-7 4 Z" fill="#fff" stroke="#0b3148" strokeWidth="1.5" />
              <circle cx="0" cy="0" r="3" fill="#ff5a6e" stroke="#fff" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="pointer-events-none absolute bottom-2 left-2 flex flex-col items-start gap-0.5">
            <div
              className="h-1.5 border-x-2 border-b-2 border-white/90"
              style={{ width: bar.px }}
            />
            <span className="rounded bg-black/50 px-1 text-[9px] text-white">{fmtM(bar.m)}</span>
          </div>
          <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/50 px-1.5 text-[10px] font-medium text-white">
            N ↑
          </div>
          <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
            <button className={btn} onClick={() => zoomBy(1.6)} aria-label={t("sceneMap.zoomIn")}>
              +
            </button>
            <button
              className={btn}
              onClick={() => zoomBy(1 / 1.6)}
              aria-label={t("sceneMap.zoomOut")}
            >
              −
            </button>
            <button className={btn} onClick={() => setView(fitView(vp, map))}>
              {t("sceneMap.fit")}
            </button>
          </div>
        </div>

        {confirm && (
          <div className="flex items-center justify-between gap-2 px-3 py-2.5">
            <p className="ui-ink-muted min-w-0 truncate text-left text-[10px] font-light">
              {target
                ? (target.name ??
                  t("sceneMap.targetAt", { x: target.x.toFixed(1), z: target.z.toFixed(1) }))
                : t("sceneMap.pickSpot")}
            </p>
            <button
              className={`${btn} shrink-0 px-4 py-2 text-[11px]`}
              disabled={!target}
              onClick={() => target && onMove(target)}
              data-testid="scene-map-go"
            >
              {t("sceneMap.moveHere")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
