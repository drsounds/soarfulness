import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { NOTE_NAMES, noteName } from "./music";
import { openRoaming, roamingAvailable } from "./RoamingFeed";
import {
  sourceOf,
  THEREMIN_CAMERAS,
  THEREMIN_LONE_HANDS,
  THEREMIN_SCALES,
  THEREMIN_SOURCES,
  THEREMIN_WAVES,
  type ThereminSettings,
} from "./settings";
import { thereminStatusKey, useThereminStatus } from "./thereminLink";

// Theremin dials. Reads and writes the app's settings handle
// (`useAppSettings(THEREMIN_DEFAULTS, ...)` in routes/index.tsx).

const add = (v: number, d: number, min: number, max: number) =>
  Math.min(max, Math.max(min, +(v + d).toFixed(2)));
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function ThereminPanel({
  theremin,
  audioOn,
}: {
  theremin: AppSettingsHandle<ThereminSettings>;
  audioOn: boolean;
}) {
  const { t } = useTranslation();
  const status = useThereminStatus();
  const th = theremin.values;
  const s = theremin.setters;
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
  const roaming = sourceOf(th) === "roaming";
  const withCamera = !roaming && th.thereminCamera !== "off";

  return (
    <>
      <SettingRow
        label={t("dial.theremin.on")}
        value={onOff(th.thereminOn)}
        onDec={() => s.thereminOn(false)}
        onInc={() => s.thereminOn(true)}
      />
      <p className={hint}>
        {th.thereminOn
          ? t(`dial.theremin.status.${thereminStatusKey(status, th, audioOn)}`)
          : t("dial.theremin.offHint")}
      </p>
      <p className={hint}>{t("dial.theremin.privacy")}</p>
      {roamingAvailable() ? (
        <SettingRow
          label={t("dial.theremin.source")}
          {...list(THEREMIN_SOURCES, th.thereminSource, s.thereminSource, (c) =>
            t(`dial.theremin.sourceValue.${c}`),
          )}
        />
      ) : (
        <p className={hint}>{t("dial.theremin.roamingUnavailable")}</p>
      )}
      {roaming ? (
        <>
          <p className={hint}>{t("dial.theremin.roamingHow")}</p>
          <button
            type="button"
            onClick={openRoaming}
            className="self-center rounded-full border ui-line-2 px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted ui-press transition active:scale-95"
          >
            {t("dial.theremin.openRoaming")}
          </button>
        </>
      ) : (
        <SettingRow
          label={t("dial.theremin.camera")}
          {...list(THEREMIN_CAMERAS, th.thereminCamera, s.thereminCamera, (c) =>
            t(`dial.theremin.cameraValue.${c}`),
          )}
        />
      )}
      {withCamera && (
        <>
          <SettingRow
            label={t("dial.theremin.videoOpacity")}
            mode="number"
            value={percent(th.thereminVideoOpacity)}
            rawValue={th.thereminVideoOpacity}
            onSet={(v) => s.thereminVideoOpacity(Math.min(1, Math.max(0, v)))}
            min={0}
            max={1}
            step={0.05}
            {...number(s.thereminVideoOpacity, 0, 1, 0.05)}
          />
          <SettingRow
            label={t("dial.theremin.bgRemoval")}
            value={onOff(th.thereminBgRemoval)}
            onDec={() => s.thereminBgRemoval(false)}
            onInc={() => s.thereminBgRemoval(true)}
          />
          {th.thereminBgRemoval && (
            <SettingRow
              label={t("dial.theremin.bgSoftness")}
              mode="number"
              value={percent(th.thereminBgSoftness)}
              rawValue={th.thereminBgSoftness}
              onSet={(v) => s.thereminBgSoftness(Math.min(1, Math.max(0, v)))}
              min={0}
              max={1}
              step={0.05}
              {...number(s.thereminBgSoftness, 0, 1, 0.05)}
            />
          )}
        </>
      )}
      {(roaming || withCamera) && (
        <>
          <SettingRow
            label={t("dial.theremin.touch")}
            value={onOff(th.thereminTouch)}
            onDec={() => s.thereminTouch(false)}
            onInc={() => s.thereminTouch(true)}
          />
          <p className={hint}>{t("dial.theremin.touchHint")}</p>
        </>
      )}
      <SettingRow
        label={t("dial.theremin.hands")}
        value={onOff(th.thereminHandsOn)}
        onDec={() => s.thereminHandsOn(false)}
        onInc={() => s.thereminHandsOn(true)}
      />
      <SettingRow
        label={t("dial.theremin.instrumentOpacity")}
        mode="number"
        value={percent(th.thereminInstrumentOpacity)}
        rawValue={th.thereminInstrumentOpacity}
        onSet={(v) => s.thereminInstrumentOpacity(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminInstrumentOpacity, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.guide")}
        value={onOff(th.thereminGuideOn)}
        onDec={() => s.thereminGuideOn(false)}
        onInc={() => s.thereminGuideOn(true)}
      />
      <SettingRow
        label={t("dial.theremin.size")}
        mode="number"
        value={percent(th.thereminSize)}
        rawValue={th.thereminSize}
        onSet={(v) => s.thereminSize(Math.min(1.5, Math.max(0.3, v)))}
        min={0.3}
        max={1.5}
        step={0.05}
        {...number(s.thereminSize, 0.3, 1.5, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.x")}
        mode="number"
        value={percent(th.thereminX)}
        rawValue={th.thereminX}
        onSet={(v) => s.thereminX(Math.min(1, Math.max(-1, v)))}
        min={-1}
        max={1}
        step={0.05}
        {...number(s.thereminX, -1, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.y")}
        mode="number"
        value={percent(th.thereminY)}
        rawValue={th.thereminY}
        onSet={(v) => s.thereminY(Math.min(1, Math.max(-1, v)))}
        min={-1}
        max={1}
        step={0.05}
        {...number(s.thereminY, -1, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.leftHanded")}
        value={onOff(th.thereminLeftHanded)}
        onDec={() => s.thereminLeftHanded(false)}
        onInc={() => s.thereminLeftHanded(true)}
      />
      <SettingRow
        label={t("dial.theremin.volume")}
        mode="number"
        value={percent(th.thereminVolume)}
        rawValue={th.thereminVolume}
        onSet={(v) => s.thereminVolume(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminVolume, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.wave")}
        {...list(THEREMIN_WAVES, th.thereminWave, s.thereminWave, (w) =>
          t(`dial.theremin.waveValue.${w}`),
        )}
      />
      <SettingRow
        label={t("dial.theremin.brightness")}
        mode="number"
        value={percent(th.thereminBrightness)}
        rawValue={th.thereminBrightness}
        onSet={(v) => s.thereminBrightness(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminBrightness, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.vibrato")}
        mode="number"
        value={percent(th.thereminVibrato)}
        rawValue={th.thereminVibrato}
        onSet={(v) => s.thereminVibrato(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminVibrato, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.reverb")}
        mode="number"
        value={percent(th.thereminReverb)}
        rawValue={th.thereminReverb}
        onSet={(v) => s.thereminReverb(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminReverb, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.glide")}
        mode="number"
        value={`${th.thereminGlide} ms`}
        rawValue={th.thereminGlide}
        onSet={(v) => s.thereminGlide(Math.round(Math.min(1000, Math.max(0, v))))}
        min={0}
        max={1000}
        step={10}
        {...number(s.thereminGlide, 0, 1000, 10)}
      />
      <SettingRow
        label={t("dial.theremin.scale")}
        {...list(THEREMIN_SCALES, th.thereminScale, s.thereminScale, (x) =>
          t(`dial.theremin.scaleValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.theremin.root")}
        {...list(
          NOTE_NAMES.map((_, i) => i),
          th.thereminRoot,
          s.thereminRoot,
          (i) => NOTE_NAMES[i],
        )}
      />
      <SettingRow
        label={t("dial.theremin.correction")}
        mode="number"
        value={percent(th.thereminCorrection)}
        rawValue={th.thereminCorrection}
        onSet={(v) => s.thereminCorrection(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.thereminCorrection, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.theremin.low")}
        mode="number"
        value={noteName(th.thereminLow)}
        rawValue={th.thereminLow}
        onSet={(v) => s.thereminLow(Math.round(Math.min(72, Math.max(24, v))))}
        min={24}
        max={72}
        step={1}
        {...number(s.thereminLow, 24, 72, 1)}
      />
      <SettingRow
        label={t("dial.theremin.high")}
        mode="number"
        value={noteName(th.thereminHigh)}
        rawValue={th.thereminHigh}
        onSet={(v) => s.thereminHigh(Math.round(Math.min(108, Math.max(48, v))))}
        min={48}
        max={108}
        step={1}
        {...number(s.thereminHigh, 48, 108, 1)}
      />
      <SettingRow
        label={t("dial.theremin.reach")}
        mode="number"
        value={`${th.thereminReach} cm`}
        rawValue={th.thereminReach}
        onSet={(v) => s.thereminReach(Math.min(60, Math.max(10, v)))}
        min={10}
        max={60}
        step={1}
        {...number(s.thereminReach, 10, 60, 1)}
      />
      <SettingRow
        label={t("dial.theremin.loneHand")}
        {...list(THEREMIN_LONE_HANDS, th.thereminLoneHand, s.thereminLoneHand, (x) =>
          t(`dial.theremin.loneHandValue.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.theremin.pinch")}
        value={onOff(th.thereminPinch)}
        onDec={() => s.thereminPinch(false)}
        onInc={() => s.thereminPinch(true)}
      />
    </>
  );
}
