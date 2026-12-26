import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Circle, Mic, MicOff, Play, Square, Trash2 } from "lucide-react";
import { humLink, useHumStatus, type HumRequest } from "./humLink";

const ICON = "h-4 w-4";

/** The hummed note, and the buttons for a hummed phrase. */
export function HumDisplay() {
  const { t } = useTranslation();
  const { mic, note, phrase, progress, hasSong, playing } = useHumStatus();
  if (mic === "off") return null;
  const on = mic === "on";
  const recording = phrase === "recording";
  const thinking = phrase === "thinking";
  const text = !on
    ? t(`dial.hum.mic.${mic}`)
    : recording
      ? t("dial.hum.recording", { seconds: progress })
      : thinking
        ? t("dial.hum.thinking", { percent: progress })
        : phrase !== "idle"
          ? t(`dial.hum.${phrase}`)
          : note || t("dial.hum.listening");
  const button = (request: HumRequest, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => {
        humLink.request = request;
      }}
      aria-label={label}
      title={label}
      className="ui-ink ui-press flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95"
    >
      {icon}
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+12.25rem)] z-20 flex justify-start px-4 sm:justify-center">
      <div className="ui-surface ui-line-2 ui-ink pointer-events-auto flex max-w-full items-center gap-1 rounded-full border py-0.5 pl-4 pr-1 backdrop-blur-md">
        {on ? (
          <Mic className={ICON} strokeWidth={1.6} />
        ) : (
          <MicOff className={ICON} strokeWidth={1.6} />
        )}
        <span
          role="status"
          data-testid="hum"
          className={`min-w-10 px-1.5 text-xs leading-snug ${thinking ? "animate-pulse" : ""}`}
        >
          {text}
        </span>
        {on &&
          !thinking &&
          button(
            "record",
            recording ? t("dial.hum.stop") : t("dial.hum.record"),
            recording ? (
              <Square className={`${ICON} fill-current`} strokeWidth={0} />
            ) : (
              <Circle className={`${ICON} fill-[#ff4d4d]`} strokeWidth={0} />
            ),
          )}
        {on && hasSong && !recording && !thinking && (
          <>
            {button(
              "play",
              playing ? t("dial.hum.pause") : t("dial.hum.play"),
              playing ? (
                <Square className={`${ICON} fill-current`} strokeWidth={0} />
              ) : (
                <Play className={`${ICON} fill-current`} strokeWidth={0} />
              ),
            )}
            {button("clear", t("dial.hum.clear"), <Trash2 className={ICON} strokeWidth={1.6} />)}
          </>
        )}
      </div>
    </div>
  );
}
