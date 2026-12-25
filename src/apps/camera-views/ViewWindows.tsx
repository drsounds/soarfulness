import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { LocateFixed, Move, RotateCcw, RotateCw, X, ZoomOut } from "lucide-react";
import { setLiveWindow } from "./liveWindows";
import { CAM_VIEW_MODES, wrapAngle, type CamViewWindow } from "./settings";
import { zoomOutAgain } from "./zoomTrigger";

// KAMERAVYER windows on the main screen. The picture itself is drawn into
// the WebGL canvas underneath (CameraViewsRuntime.renderWindows); this is
// the frame round it: a bar to drag it by, buttons for the view, a corner
// to resize it, and the picture area, where dragging turns the view round
// the bather (sideways = angle, up/down = height) and pinching or the wheel
// changes the distance.

type Gesture =
  | { kind: "move"; sx: number; sy: number; start: CamViewWindow }
  | { kind: "resize"; sx: number; sy: number; start: CamViewWindow }
  | { kind: "orbit"; sx: number; sy: number; start: CamViewWindow; pinch0: number | null };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function WindowFrame({
  w,
  onChange,
  onClose,
}: {
  w: CamViewWindow;
  onChange: (patch: Partial<CamViewWindow>) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Partial<CamViewWindow> | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const cur = draft ? { ...w, ...draft } : w;

  const update = (patch: Partial<CamViewWindow> | null) => {
    setDraft(patch);
    setLiveWindow(w.id, patch);
  };

  const begin = (kind: "move" | "resize" | "orbit") => (e: ReactPointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (kind === "orbit" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = {
        kind: "orbit",
        sx: e.clientX,
        sy: e.clientY,
        start: cur,
        pinch0: Math.hypot(a.x - b.x, a.y - b.y),
      };
      return;
    }
    const at = { sx: e.clientX, sy: e.clientY, start: cur };
    gesture.current = kind === "orbit" ? { kind, ...at, pinch0: null } : { kind, ...at };
  };

  const moveTo = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    e.stopPropagation();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Fractions of the layer the windows sit in (the scene's size).
    const box = frameRef.current?.parentElement?.getBoundingClientRect();
    const vw = box?.width || window.innerWidth || 1;
    const vh = box?.height || window.innerHeight || 1;
    const dx = e.clientX - g.sx;
    const dy = e.clientY - g.sy;
    const s = g.start;
    if (g.kind === "move") {
      update({
        x: clamp(s.x + dx / vw, 0, 1 - s.w),
        y: clamp(s.y + dy / vh, 0, 1 - s.h),
      });
    } else if (g.kind === "resize") {
      update({
        w: clamp(s.w + dx / vw, 0.12, 1 - s.x),
        h: clamp(s.h + dy / vh, 0.1, 1 - s.y),
      });
    } else if (g.pinch0) {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 4) update({ distance: Math.max(0.3, (s.distance * g.pinch0) / d) });
    } else {
      // Dragging right swings the camera round to the bather's right.
      update({
        angle: wrapAngle(s.angle - dx * 0.5),
        height: s.height + dy * 0.02,
      });
    }
  };

  const end = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (!gesture.current) return;
    e.stopPropagation();
    if (pointers.current.size > 0) return;
    gesture.current = null;
    if (draft) onChange(draft);
    update(null);
  };

  const onWheel = (e: ReactWheelEvent) => {
    e.stopPropagation();
    onChange({ distance: Math.max(0.3, cur.distance * Math.pow(1.1, Math.sign(e.deltaY))) });
  };

  const modeIdx = Math.max(0, CAM_VIEW_MODES.indexOf(cur.mode));
  const zoomMode = cur.mode === "zoomFreeze";
  const fixedMode = cur.mode === "fixedTrack";
  const btn =
    "pointer-events-auto grid h-6 min-w-6 place-items-center rounded-full ui-surface px-1.5 text-[9px] tracking-[0.15em] ui-ink active:scale-95";

  return (
    <div
      ref={frameRef}
      data-pip-scene=""
      data-camera-view-window={w.id}
      className="absolute rounded-lg border ui-line-3"
      style={{
        left: `${cur.x * 100}%`,
        top: `${cur.y * 100}%`,
        width: `${cur.w * 100}%`,
        height: `${cur.h * 100}%`,
        boxShadow: "0 4px 18px rgba(0,0,0,0.35)",
      }}
    >
      {/* The picture: drag to turn round the bather, pinch / wheel for distance. */}
      <div
        className="pointer-events-auto absolute inset-0 touch-none"
        onPointerDown={begin("orbit")}
        onPointerMove={moveTo}
        onPointerUp={end}
        onPointerCancel={end}
        onWheel={onWheel}
      />
      <div className="absolute inset-x-1 top-1 flex items-center gap-1">
        <button
          type="button"
          aria-label={t("cameraViews.window.move")}
          className={`${btn} cursor-move touch-none`}
          onPointerDown={begin("move")}
          onPointerMove={moveTo}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <Move className="h-3 w-3" />
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => onChange({ mode: CAM_VIEW_MODES[(modeIdx + 1) % CAM_VIEW_MODES.length] })}
        >
          {t(`cameraViews.mode.${cur.mode}`)}
        </button>
        <button
          type="button"
          aria-label={t("cameraViews.window.turnLeft")}
          className={btn}
          onClick={() => onChange({ angle: wrapAngle(Math.round(cur.angle / 45) * 45 - 45) })}
        >
          <RotateCcw className="h-3 w-3" />
        </button>
        <button
          type="button"
          aria-label={t("cameraViews.window.turnRight")}
          className={btn}
          onClick={() => onChange({ angle: wrapAngle(Math.round(cur.angle / 45) * 45 + 45) })}
        >
          <RotateCw className="h-3 w-3" />
        </button>
        {fixedMode && (
          <button
            type="button"
            aria-label={t("cameraViews.placeAgain")}
            className={btn}
            onClick={() => zoomOutAgain(`window:${w.id}`)}
          >
            <LocateFixed className="h-3 w-3" />
          </button>
        )}
        {zoomMode && (
          <button
            type="button"
            aria-label={t("cameraViews.zoomAgain")}
            className={btn}
            onClick={() => zoomOutAgain(`window:${w.id}`)}
          >
            <ZoomOut className="h-3 w-3" />
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          aria-label={t("cameraViews.window.close")}
          className={btn}
          onClick={onClose}
        >
          <X className="h-3 w-3" />
        </button>
      </div>
      <div
        aria-label={t("cameraViews.window.resize")}
        className="pointer-events-auto absolute -bottom-1 -right-1 h-5 w-5 cursor-nwse-resize touch-none rounded-br-lg border-b-2 border-r-2 ui-line-3"
        onPointerDown={begin("resize")}
        onPointerMove={moveTo}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  );
}

export function ViewWindows({
  windows,
  setWindows,
}: {
  windows: CamViewWindow[];
  setWindows: (fn: (prev: CamViewWindow[]) => CamViewWindow[]) => void;
}) {
  if (!windows.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5]">
      {windows.map((w) => (
        <WindowFrame
          key={w.id}
          w={w}
          onChange={(patch) =>
            setWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, ...patch } : x)))
          }
          onClose={() => setWindows((prev) => prev.filter((x) => x.id !== w.id))}
        />
      ))}
    </div>
  );
}
