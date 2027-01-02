import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { worldToMap } from "./mapFrame";
import { miniMapView } from "./miniMapView";
import type { SceneMapPin, SceneMapSnapshot } from "./SceneMapOverlay";
import { MAP_WATER_RGB } from "./topDown";

// KARTA mini map: a small map window on the main view, always centered on
// the player. North up (the arrow turns) or heading up (the map turns).
// Tapping it opens the full map. The image is the same top-down render the
// full map uses; the window only moves and turns it, once per frame, without
// re-rendering React.

type Props = {
  /** The latest top-down render (null = not drawn yet). */
  snapshot: SceneMapSnapshot | null;
  spawns: SceneMapPin[];
  /** Player position + yaw, read every frame. */
  getPlayer: () => { x: number; z: number; yaw: number };
  sizePx: number;
  /** Metres from the player to the window's edge. */
  rangeM: number;
  headingUp: boolean;
  round: boolean;
  onOpen: () => void;
};

const WATER = `rgb(${MAP_WATER_RGB.join(", ")})`;

export function SceneMiniMap({
  snapshot,
  spawns,
  getPlayer,
  sizePx,
  rangeM,
  headingUp,
  round,
  onOpen,
}: Props) {
  const { t } = useTranslation();
  const layerRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<SVGSVGElement>(null);
  const northRef = useRef<HTMLSpanElement>(null);
  const frame = snapshot?.frame ?? null;

  useEffect(() => {
    let raf = 0;
    let last = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const p = getPlayer();
      const f = frame ?? {
        minX: p.x - rangeM,
        minZ: p.z - rangeM,
        width: rangeM * 2,
        height: rangeM * 2,
      };
      const v = miniMapView(f, p, sizePx, rangeM, headingUp);
      const key = `${v.layerTransform}|${v.arrowRotation.toFixed(3)}`;
      if (key === last) return;
      last = key;
      const layer = layerRef.current;
      if (layer) {
        layer.style.width = `${v.layerW}px`;
        layer.style.height = `${v.layerH}px`;
        layer.style.transform = v.layerTransform;
      }
      if (arrowRef.current)
        arrowRef.current.style.transform = `rotate(${v.arrowRotation.toFixed(3)}rad)`;
      const n = northRef.current;
      if (n) {
        const r = sizePx / 2 - 9;
        n.style.transform = `translate(${(v.north.x * r).toFixed(1)}px, ${(v.north.y * r).toFixed(1)}px)`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [getPlayer, frame, sizePx, rangeM, headingUp]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`pointer-events-auto relative block overflow-hidden border ui-line-2 shadow-lg transition active:scale-[0.97] ${
        round ? "rounded-full" : "rounded-xl"
      }`}
      style={{ width: sizePx, height: sizePx, background: WATER }}
      aria-label={t("sceneMap.miniAria")}
      title={t("sceneMap.miniAria")}
      data-testid="scene-mini-map"
    >
      <div
        ref={layerRef}
        className="pointer-events-none absolute top-0 left-0"
        style={{ transformOrigin: "0 0" }}
      >
        {snapshot?.url && (
          <img src={snapshot.url} alt="" draggable={false} className="block h-full w-full" />
        )}
        {frame &&
          spawns.map((s) => {
            const { u, v } = worldToMap(frame, s);
            return (
              <span
                key={s.id}
                className="absolute block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-amber-400"
                style={{ left: `${u * 100}%`, top: `${v * 100}%` }}
              />
            );
          })}
      </div>
      <svg
        ref={arrowRef}
        viewBox="-12 -14 24 26"
        width="22"
        height="24"
        className="pointer-events-none absolute"
        style={{ left: sizePx / 2 - 11, top: sizePx / 2 - 13, transformOrigin: "11px 13px" }}
        aria-hidden="true"
      >
        <path d="M0 -13 L7 4 L0 0 L-7 4 Z" fill="#fff" stroke="#0b3148" strokeWidth="1.5" />
        <circle cx="0" cy="0" r="3" fill="#ff5a6e" stroke="#fff" strokeWidth="1.5" />
      </svg>
      <span
        ref={northRef}
        className="pointer-events-none absolute flex h-3.5 w-3.5 items-center justify-center rounded-full bg-black/55 text-[8px] leading-none font-medium text-white"
        style={{ left: sizePx / 2 - 7, top: sizePx / 2 - 7 }}
        aria-hidden="true"
      >
        N
      </span>
      {!snapshot?.url && (
        <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[8px] font-light tracking-wider text-white/70">
          {t("sceneMap.title")}
        </span>
      )}
    </button>
  );
}
