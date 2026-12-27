import type { PointerEvent } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { openRoaming } from "./RoamingFeed";
import { playsByTouch, type ThereminSettings } from "./settings";
import { thereminLink, thereminStatusKey, useThereminStatus } from "./thereminLink";

const LOADING = new Set(["starting", "loadingHands", "loadingBackground", "roaming.connecting"]);
/** What the user can set right in Roaming. */
const NEEDS_ROAMING = new Set(["roaming.stopped", "roaming.waiting"]);

/** The surface that fingers play on. Sits right above the water, below every HUD control. */
export function ThereminTouchSurface({ values }: { values: ThereminSettings }) {
  if (!playsByTouch(values)) return null;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    thereminLink.pointers.set(e.pointerId, {
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
    });
  };
  const end = (e: PointerEvent<HTMLDivElement>) => thereminLink.pointers.delete(e.pointerId);
  return (
    <div
      className="absolute inset-0 touch-none select-none"
      data-theremin-touch=""
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => {
        if (!thereminLink.pointers.has(e.pointerId)) return;
        // Playing must not keep the buttons awake.
        e.stopPropagation();
        move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  );
}

/** What the theremin is doing, and the way to put it (and the camera) away. */
export function ThereminBadge({
  theremin,
  audioOn,
  body,
}: {
  theremin: AppSettingsHandle<ThereminSettings>;
  audioOn: boolean;
  /** What to say while a whole body plays instead of the hands. */
  body?: string;
}) {
  const { t } = useTranslation();
  const status = useThereminStatus();
  const key = thereminStatusKey(status, theremin.values, audioOn, !body);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+5rem)] z-20 flex justify-center px-6">
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-end gap-2 rounded-3xl border ui-line-2 ui-surface py-1 pl-4 pr-1 backdrop-blur-md">
        <span
          role="status"
          className={`min-w-0 text-[11px] font-light leading-snug ui-ink ${NEEDS_ROAMING.has(key) ? "basis-full pr-3 pt-1" : "flex-1"} ${LOADING.has(key) ? "animate-pulse" : ""}`}
        >
          {body && key === "play" ? body : t(`dial.theremin.status.${key}`)}
        </span>
        {NEEDS_ROAMING.has(key) && (
          <button
            type="button"
            onClick={openRoaming}
            className="shrink-0 rounded-full border ui-line-2 px-3 py-1.5 text-[11px] font-light ui-ink ui-press transition active:scale-95"
          >
            {t("dial.theremin.openRoaming")}
          </button>
        )}
        <button
          type="button"
          onClick={() => theremin.setters.thereminOn(false)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full ui-ink ui-press transition active:scale-95"
          aria-label={t("dial.theremin.stop")}
          title={t("dial.theremin.stop")}
        >
          <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
