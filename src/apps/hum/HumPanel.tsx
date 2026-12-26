import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import type { ChordsSettings } from "@/apps/chords/settings";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { HUM_INTERVALS, HUM_KEYS, HUM_ROLES, HUM_SNAPS, type HumSettings } from "./settings";

// Humming dials. Reads and writes the app's settings handle
// (`useAppSettings(HUM_DEFAULTS, ...)` in routes/index.tsx).

const add = (v: number, d: number, min: number, max: number) =>
  Math.min(max, Math.max(min, +(v + d).toFixed(2)));
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function HumPanel({
  hum,
  chords,
  thereminOn,
}: {
  hum: AppSettingsHandle<HumSettings>;
  chords: AppSettingsHandle<ChordsSettings>;
  thereminOn: boolean;
}) {
  const { t } = useTranslation();
  const v = hum.values;
  const s = hum.setters;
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
        label={t("dial.hum.on")}
        value={onOff(v.humOn)}
        onDec={() => s.humOn(false)}
        onInc={() => s.humOn(true)}
      />
      <p className={hint}>{t("dial.hum.hint")}</p>
      {!thereminOn && <p className={hint}>{t("dial.chords.offHint")}</p>}
      {v.humOn && !chords.values.chordsOn && (
        <SettingRow
          label={t("dial.chords.on")}
          value={onOff(false)}
          onDec={() => chords.setters.chordsOn(false)}
          onInc={() => chords.setters.chordsOn(true)}
        />
      )}
      <SettingRow
        label={t("dial.hum.role")}
        {...list(HUM_ROLES, v.humRole, s.humRole, (x) => t(`dial.hum.roleValue.${x}`))}
      />
      <SettingRow
        label={t("dial.hum.snap")}
        {...list(HUM_SNAPS, v.humSnap, s.humSnap, (x) => t(`dial.hum.snapValue.${x}`))}
      />
      <SettingRow
        label={t("dial.hum.interval")}
        {...list(HUM_INTERVALS, v.humInterval, s.humInterval, (x) =>
          t(`dial.hum.intervalValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.hum.octave")}
        mode="number"
        value={String(v.humOctave)}
        rawValue={v.humOctave}
        onSet={(v) => s.humOctave(Math.round(Math.min(3, Math.max(-1, v))))}
        min={-1}
        max={3}
        step={1}
        {...number(s.humOctave, -1, 3, 1)}
      />
      <SettingRow
        label={t("dial.hum.level")}
        mode="number"
        value={percent(v.humLevel)}
        rawValue={v.humLevel}
        onSet={(v) => s.humLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.humLevel, 0, 1, 0.05)}
      />
      <p className={hint}>{t("dial.hum.phraseHint")}</p>
      <SettingRow
        label={t("dial.hum.key")}
        {...list(HUM_KEYS, v.humKey, s.humKey, (x) => t(`dial.hum.keyValue.${x}`))}
      />
      <SettingRow
        label={t("dial.hum.sensitivity")}
        mode="number"
        value={percent(v.humSensitivity)}
        rawValue={v.humSensitivity}
        onSet={(v) => s.humSensitivity(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.humSensitivity, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.hum.headphones")}
        value={onOff(v.humHeadphones)}
        onDec={() => s.humHeadphones(false)}
        onInc={() => s.humHeadphones(true)}
      />
      <p className={hint}>{t("dial.hum.headphonesHint")}</p>
    </>
  );
}
