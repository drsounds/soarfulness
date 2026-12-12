import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { ANALOG_TV_STANDARDS, type AnalogTvSettings } from "./settings";

// ANALOG TV dials, shown in the "graphics" settings group right after RETRO.
// Reads and writes the app's settings handle
// (`useAppSettings(ANALOG_TV_DEFAULTS, ...)` in routes/index.tsx).

export function AnalogTvPanel({ analogTv }: { analogTv: AppSettingsHandle<AnalogTvSettings> }) {
  const { t } = useTranslation();
  const onOff = (b: boolean) => (b ? t("common.on") : t("common.off"));
  const v = analogTv.values;
  const s = analogTv.setters;
  const setAnalogTvStandard = s.analogTvStandard;
  const n = ANALOG_TV_STANDARDS.length;
  return (
    <>
      <SettingRow
        label={t("dial.camera.analogTv")}
        value={onOff(v.analogTvOn)}
        onDec={() => s.analogTvOn(false)}
        onInc={() => s.analogTvOn(true)}
      />
      {v.analogTvOn && (
        <>
          <SettingRow
            label={t("dial.camera.analogTvStandard")}
            value={t(`dial.camera.analogTvStandardValue.${v.analogTvStandard}`)}
            options={ANALOG_TV_STANDARDS.map((m) => t(`dial.camera.analogTvStandardValue.${m}`))}
            selectedIndex={Math.max(0, ANALOG_TV_STANDARDS.indexOf(v.analogTvStandard))}
            onSelectIndex={(i) => setAnalogTvStandard(ANALOG_TV_STANDARDS[i])}
            onDec={() =>
              setAnalogTvStandard(
                (m) => ANALOG_TV_STANDARDS[(ANALOG_TV_STANDARDS.indexOf(m) - 1 + n) % n],
              )
            }
            onInc={() =>
              setAnalogTvStandard(
                (m) => ANALOG_TV_STANDARDS[(ANALOG_TV_STANDARDS.indexOf(m) + 1) % n],
              )
            }
          />
          <SettingRow
            label={t("dial.camera.analogTvSaturation")}
            mode="number"
            value={`${Math.round(v.analogTvSaturation * 100)}%`}
            rawValue={v.analogTvSaturation}
            onSet={(v) => s.analogTvSaturation(v)}
            min={0}
            max={2}
            step={0.05}
            onDec={() => s.analogTvSaturation((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvSaturation((x) => Math.min(2, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvHue")}
            mode="number"
            value={`${Math.round(v.analogTvHue)}°`}
            rawValue={v.analogTvHue}
            onSet={(v) => s.analogTvHue(v)}
            min={-180}
            max={180}
            step={5}
            onDec={() => s.analogTvHue((x) => Math.max(-180, +(x - 5).toFixed(0)))}
            onInc={() => s.analogTvHue((x) => Math.min(180, +(x + 5).toFixed(0)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvDetune")}
            mode="number"
            value={`${Math.round(v.analogTvDetune * 100)}%`}
            rawValue={v.analogTvDetune}
            onSet={(v) => s.analogTvDetune(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvDetune((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvDetune((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvNoise")}
            mode="number"
            value={`${Math.round(v.analogTvNoise * 100)}%`}
            rawValue={v.analogTvNoise}
            onSet={(v) => s.analogTvNoise(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvNoise((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvNoise((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvGhosting")}
            mode="number"
            value={`${Math.round(v.analogTvGhosting * 100)}%`}
            rawValue={v.analogTvGhosting}
            onSet={(v) => s.analogTvGhosting(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvGhosting((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvGhosting((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvGhostOffset")}
            mode="number"
            value={`${Math.round(v.analogTvGhostOffset)}px`}
            rawValue={v.analogTvGhostOffset}
            onSet={(v) => s.analogTvGhostOffset(v)}
            min={0}
            max={40}
            step={1}
            onDec={() => s.analogTvGhostOffset((x) => Math.max(0, +(x - 1).toFixed(0)))}
            onInc={() => s.analogTvGhostOffset((x) => Math.min(40, +(x + 1).toFixed(0)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvJitter")}
            mode="number"
            value={`${Math.round(v.analogTvJitter * 100)}%`}
            rawValue={v.analogTvJitter}
            onSet={(v) => s.analogTvJitter(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvJitter((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvJitter((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvDotCrawl")}
            mode="number"
            value={`${Math.round(v.analogTvDotCrawl * 100)}%`}
            rawValue={v.analogTvDotCrawl}
            onSet={(v) => s.analogTvDotCrawl(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvDotCrawl((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvDotCrawl((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvChromaBleed")}
            mode="number"
            value={`${Math.round(v.analogTvChromaBleed * 100)}%`}
            rawValue={v.analogTvChromaBleed}
            onSet={(v) => s.analogTvChromaBleed(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvChromaBleed((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvChromaBleed((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvLumaBlur")}
            mode="number"
            value={`${Math.round(v.analogTvLumaBlur * 100)}%`}
            rawValue={v.analogTvLumaBlur}
            onSet={(v) => s.analogTvLumaBlur(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvLumaBlur((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvLumaBlur((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvScanlines")}
            mode="number"
            value={`${Math.round(v.analogTvScanlines * 100)}%`}
            rawValue={v.analogTvScanlines}
            onSet={(v) => s.analogTvScanlines(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvScanlines((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvScanlines((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvVignette")}
            mode="number"
            value={`${Math.round(v.analogTvVignette * 100)}%`}
            rawValue={v.analogTvVignette}
            onSet={(v) => s.analogTvVignette(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvVignette((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvVignette((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvCurvature")}
            mode="number"
            value={`${Math.round(v.analogTvCurvature * 100)}%`}
            rawValue={v.analogTvCurvature}
            onSet={(v) => s.analogTvCurvature(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvCurvature((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvCurvature((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.camera.analogTvRoll")}
            mode="number"
            value={`${Math.round(v.analogTvRoll * 100)}%`}
            rawValue={v.analogTvRoll}
            onSet={(v) => s.analogTvRoll(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.analogTvRoll((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
            onInc={() => s.analogTvRoll((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
        </>
      )}
    </>
  );
}
