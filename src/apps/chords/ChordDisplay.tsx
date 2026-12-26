import { useTranslation } from "react-i18next";
import { chordsLink, useChordView } from "./chordsLink";

/** The chord now, the next one and the beat. A tap goes on to the next chord. */
export function ChordDisplay() {
  const { t } = useTranslation();
  const view = useChordView();
  if (!view) return null;
  const label = t("dial.chords.nextAria", { now: view.now, next: view.next });
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+9rem)] z-20 flex justify-start pl-4 sm:justify-center sm:pl-0">
      <button
        type="button"
        onClick={() => {
          chordsLink.tapped = true;
        }}
        aria-label={label}
        title={label}
        className="ui-surface ui-line-2 ui-ink ui-press pointer-events-auto flex items-center gap-3 rounded-full border px-5 py-2 backdrop-blur-md transition active:scale-95"
      >
        <span className="text-xl font-medium leading-none">{view.now}</span>
        {view.changes && <span className="text-xs">{view.changes}</span>}
        <span className={`text-xs ${view.waiting ? "animate-pulse" : "ui-ink-muted"}`}>
          → {view.next}
        </span>
        {view.riff && <span className="text-xs">{t(`dial.chords.riffValue.${view.riff}`)}</span>}
        {view.beat !== null && (
          <span aria-hidden className="flex items-center gap-1" data-beat={view.beat}>
            {Array.from({ length: view.meter }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full bg-current ${i === 0 ? "w-3" : "w-1.5"} ${
                  i === view.beat ? "" : "opacity-25"
                }`}
              />
            ))}
          </span>
        )}
      </button>
    </div>
  );
}
