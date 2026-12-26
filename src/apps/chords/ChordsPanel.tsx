import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { NOTE_NAMES } from "@/apps/theremin/music";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { METERS, TIMINGS } from "./BeatClock";
import { CHORD_GESTURES } from "./handGesture";
import { CHORD_FORMAT_IDS, CHORD_SCALE_IDS, PROGRESSION_IDS } from "./harmony";
import { CHORD_HEIGHTS, CHORD_LEADS, type ChordsSettings } from "./settings";

// Chord dials. Reads and writes the app's settings handle
// (`useAppSettings(CHORDS_DEFAULTS, ...)` in routes/index.tsx).

const CHORD_GAPS = [1, 2, 3, 4];
const ROOTS = NOTE_NAMES.map((_, i) => i);
const add = (v: number, d: number, min: number, max: number) =>
  Math.min(max, Math.max(min, +(v + d).toFixed(2)));
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function ChordsPanel({
  chords,
  thereminOn,
}: {
  chords: AppSettingsHandle<ChordsSettings>;
  thereminOn: boolean;
}) {
  const { t } = useTranslation();
  const v = chords.values;
  const s = chords.setters;
  const hint =
    "max-w-[16rem] self-center text-center text-[10px] font-light leading-snug ui-ink-faint";
  const onOff = (on: boolean) => (on ? t("common.on") : t("common.off"));
  const list = <T,>(
    options: readonly T[],
    current: T,
    set: (v: T) => void,
    label: (v: T) => string,
  ) => {
    const i = Math.max(0, options.indexOf(current));
    const to = (n: number) => set(options[(n + options.length) % options.length]);
    return {
      value: label(options[i]),
      options: options.map(label),
      selectedIndex: i,
      onSelectIndex: to,
      onDec: () => to(i - 1),
      onInc: () => to(i + 1),
    };
  };
  const number = (
    set: Dispatch<SetStateAction<number>>,
    min: number,
    max: number,
    step: number,
  ) => ({
    onDec: () => set((x) => add(x, -step, min, max)),
    onInc: () => set((x) => add(x, step, min, max)),
  });

  return (
    <>
      <SettingRow
        label={t("dial.chords.on")}
        value={onOff(v.chordsOn)}
        onDec={() => s.chordsOn(false)}
        onInc={() => s.chordsOn(true)}
      />
      <p className={hint}>{t("dial.chords.hint")}</p>
      {!thereminOn && <p className={hint}>{t("dial.chords.offHint")}</p>}
      <SettingRow
        label={t("dial.chords.root")}
        {...list(ROOTS, v.chordsRoot, s.chordsRoot, (x) => NOTE_NAMES[x])}
      />
      <SettingRow
        label={t("dial.chords.scale")}
        {...list(CHORD_SCALE_IDS, v.chordsScale, s.chordsScale, (x) =>
          t(`dial.chords.scaleValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.chords.format")}
        {...list(CHORD_FORMAT_IDS, v.chordsFormat, s.chordsFormat, (x) =>
          t(`dial.chords.formatValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.chords.progression")}
        {...list(PROGRESSION_IDS, v.chordsProgression, s.chordsProgression, (x) =>
          x === "fitting" ? t("dial.chords.fitting") : x.replaceAll(" ", " – "),
        )}
      />
      <SettingRow
        label={t("dial.chords.gesture")}
        {...list(CHORD_GESTURES, v.chordsGesture, s.chordsGesture, (x) =>
          t(`dial.chords.gestureValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.chords.tempo")}
        mode="number"
        value={`${v.chordsTempo} BPM`}
        rawValue={v.chordsTempo}
        onSet={(v) => s.chordsTempo(Math.round(Math.min(200, Math.max(30, v))))}
        min={30}
        max={200}
        step={1}
        {...number(s.chordsTempo, 30, 200, 1)}
      />
      <SettingRow
        label={t("dial.chords.meter")}
        {...list(METERS, v.chordsMeter, s.chordsMeter, String)}
      />
      <SettingRow
        label={t("dial.chords.timing")}
        {...list(TIMINGS, v.chordsTiming, s.chordsTiming, (x) => t(`dial.chords.timingValue.${x}`))}
      />
      <SettingRow
        label={t("dial.chords.melodyTiming")}
        {...list(TIMINGS, v.chordsMelodyTiming, s.chordsMelodyTiming, (x) =>
          t(`dial.chords.timingValue.${x}`),
        )}
      />
      <p className={hint}>{t("dial.chords.timingHint")}</p>
      <SettingRow
        label={t("dial.chords.height")}
        {...list(CHORD_HEIGHTS, v.chordsHeight, s.chordsHeight, (x) =>
          t(`dial.chords.heightValue.${x}`),
        )}
      />
      <p className={hint}>{t("dial.chords.heightHint")}</p>
      <SettingRow
        label={t("dial.chords.level")}
        mode="number"
        value={percent(v.chordsLevel)}
        rawValue={v.chordsLevel}
        onSet={(v) => s.chordsLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.chordsLevel, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.chords.lead")}
        {...list(CHORD_LEADS, v.chordsLead, s.chordsLead, (x) => t(`dial.chords.leadValue.${x}`))}
      />
      <SettingRow
        label={t("dial.chords.bends")}
        value={onOff(v.chordsBends)}
        onDec={() => s.chordsBends(false)}
        onInc={() => s.chordsBends(true)}
      />
      <p className={hint}>{t("dial.chords.bendsHint")}</p>
      <SettingRow
        label={t("dial.chords.fingers")}
        value={onOff(v.chordsFingers)}
        onDec={() => s.chordsFingers(false)}
        onInc={() => s.chordsFingers(true)}
      />
      <p className={hint}>{t("dial.chords.fingersHint")}</p>
      <SettingRow
        label={t("dial.chords.riffs")}
        value={onOff(v.chordsRiffs)}
        onDec={() => s.chordsRiffs(false)}
        onInc={() => s.chordsRiffs(true)}
      />
      <p className={hint}>{t("dial.chords.riffsHint")}</p>
      <SettingRow
        label={t("dial.chords.gap")}
        {...list(CHORD_GAPS, v.chordsGap, s.chordsGap, String)}
      />
      <p className={hint}>{t("dial.chords.gapHint")}</p>
      <SettingRow
        label={t("dial.chords.melodyLevel")}
        mode="number"
        value={percent(v.chordsMelodyLevel)}
        rawValue={v.chordsMelodyLevel}
        onSet={(v) => s.chordsMelodyLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.chordsMelodyLevel, 0, 1, 0.05)}
      />
    </>
  );
}
