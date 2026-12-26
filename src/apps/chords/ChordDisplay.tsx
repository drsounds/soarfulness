import { useTranslation } from "react-i18next";
import { chordsLink, useChordNames } from "./chordsLink";

/** The chord now and the next one. A tap goes on to the next. */
export function ChordDisplay() {
  const { t } = useTranslation();
  const names = useChordNames();
  if (!names) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+9rem)] z-20 flex justify-center">
      <button
        type="button"
        onClick={() => {
          chordsLink.tapped = true;
        }}
        aria-label={t("dial.chords.nextAria", names)}
        title={t("dial.chords.nextAria", names)}
        className="ui-surface ui-line-2 ui-ink ui-press pointer-events-auto flex items-baseline gap-3 rounded-full border px-5 py-2 backdrop-blur-md transition active:scale-95"
      >
        <span className="text-xl font-medium leading-none">{names.now}</span>
        <span className="ui-ink-muted text-xs">→ {names.next}</span>
      </button>
    </div>
  );
}
