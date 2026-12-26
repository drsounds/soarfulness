import type { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { noteName } from "@/apps/theremin/music";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { EqualizerCurve } from "./EqualizerCurve";
import { PILL } from "./pill";
import { SampleLibrary } from "./SampleLibrary";
import { SamplePicker } from "./SamplePicker";
import {
  EQUALIZER_FLAT,
  GESTURE_TARGETS,
  IMPULSE_SOURCES,
  NOISE_COLORS,
  type SynthSettings,
} from "./settings";

// Synthesizer dials. Reads and writes the app's settings handle
// (`useAppSettings(SYNTH_DEFAULTS, ...)` in routes/index.tsx).

const add = (v: number, d: number, min: number, max: number) =>
  Math.min(max, Math.max(min, +(v + d).toFixed(2)));
const percent = (v: number) => `${Math.round(v * 100)}%`;
const db = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`;

export function SynthPanel({
  synth,
  thereminOn,
}: {
  synth: AppSettingsHandle<SynthSettings>;
  thereminOn: boolean;
}) {
  const { t } = useTranslation();
  const v = synth.values;
  const s = synth.setters;
  const hint =
    "max-w-[16rem] self-center text-center text-[10px] font-light leading-snug ui-ink-faint";
  const heading = "self-center pt-4 text-[10px] font-medium tracking-[0.28em] ui-ink-muted";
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
      {!thereminOn && <p className={hint}>{t("dial.synth.offHint")}</p>}
      <h3 className={heading}>{t("dial.synth.section.tone")}</h3>
      <p className={hint}>{t("dial.synth.toneHint")}</p>
      <SettingRow
        label={t("dial.synth.toneLevel")}
        mode="number"
        value={percent(v.synthToneLevel)}
        rawValue={v.synthToneLevel}
        onSet={(v) => s.synthToneLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthToneLevel, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.resonance")}
        mode="number"
        value={percent(v.synthResonance)}
        rawValue={v.synthResonance}
        onSet={(v) => s.synthResonance(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthResonance, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.drive")}
        mode="number"
        value={percent(v.synthDrive)}
        rawValue={v.synthDrive}
        onSet={(v) => s.synthDrive(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthDrive, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.detune")}
        mode="number"
        value={`${v.synthDetune} cent`}
        rawValue={v.synthDetune}
        onSet={(v) => s.synthDetune(Math.min(100, Math.max(0, v)))}
        min={0}
        max={100}
        step={1}
        {...number(s.synthDetune, 0, 100, 1)}
      />
      <SettingRow
        label={t("dial.synth.sub")}
        mode="number"
        value={percent(v.synthSub)}
        rawValue={v.synthSub}
        onSet={(v) => s.synthSub(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthSub, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.vibratoRate")}
        mode="number"
        value={`${v.synthVibratoRate} Hz`}
        rawValue={v.synthVibratoRate}
        onSet={(v) => s.synthVibratoRate(Math.min(12, Math.max(0.1, v)))}
        min={0.1}
        max={12}
        step={0.1}
        {...number(s.synthVibratoRate, 0.1, 12, 0.1)}
      />
      <h3 className={heading}>{t("dial.synth.section.grains")}</h3>
      <SettingRow
        label={t("dial.synth.grainLevel")}
        mode="number"
        value={percent(v.synthGrainLevel)}
        rawValue={v.synthGrainLevel}
        onSet={(v) => s.synthGrainLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthGrainLevel, 0, 1, 0.05)}
      />
      <SamplePicker
        label={t("dial.synth.grainSample")}
        value={v.synthGrainSample}
        onPick={s.synthGrainSample}
      />
      <SettingRow
        label={t("dial.synth.grainSize")}
        mode="number"
        value={`${v.synthGrainSize} ms`}
        rawValue={v.synthGrainSize}
        onSet={(v) => s.synthGrainSize(Math.min(500, Math.max(10, v)))}
        min={10}
        max={500}
        step={5}
        {...number(s.synthGrainSize, 10, 500, 5)}
      />
      <SettingRow
        label={t("dial.synth.grainDensity")}
        mode="number"
        value={`${v.synthGrainDensity} /s`}
        rawValue={v.synthGrainDensity}
        onSet={(v) => s.synthGrainDensity(Math.min(80, Math.max(1, v)))}
        min={1}
        max={80}
        step={1}
        {...number(s.synthGrainDensity, 1, 80, 1)}
      />
      <SettingRow
        label={t("dial.synth.grainPosition")}
        mode="number"
        value={percent(v.synthGrainPosition)}
        rawValue={v.synthGrainPosition}
        onSet={(v) => s.synthGrainPosition(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.01}
        {...number(s.synthGrainPosition, 0, 1, 0.01)}
      />
      <SettingRow
        label={t("dial.synth.grainDrift")}
        mode="number"
        value={`${percent(v.synthGrainDrift)}/s`}
        rawValue={v.synthGrainDrift}
        onSet={(v) => s.synthGrainDrift(Math.min(1, Math.max(-1, v)))}
        min={-1}
        max={1}
        step={0.01}
        {...number(s.synthGrainDrift, -1, 1, 0.01)}
      />
      <SettingRow
        label={t("dial.synth.grainSpray")}
        mode="number"
        value={percent(v.synthGrainSpray)}
        rawValue={v.synthGrainSpray}
        onSet={(v) => s.synthGrainSpray(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.01}
        {...number(s.synthGrainSpray, 0, 1, 0.01)}
      />
      <SettingRow
        label={t("dial.synth.grainScatter")}
        mode="number"
        value={`${v.synthGrainScatter} cent`}
        rawValue={v.synthGrainScatter}
        onSet={(v) => s.synthGrainScatter(Math.min(1200, Math.max(0, v)))}
        min={0}
        max={1200}
        step={5}
        {...number(s.synthGrainScatter, 0, 1200, 5)}
      />
      <SettingRow
        label={t("dial.synth.grainSpread")}
        mode="number"
        value={percent(v.synthGrainSpread)}
        rawValue={v.synthGrainSpread}
        onSet={(v) => s.synthGrainSpread(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthGrainSpread, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.grainReverse")}
        mode="number"
        value={percent(v.synthGrainReverse)}
        rawValue={v.synthGrainReverse}
        onSet={(v) => s.synthGrainReverse(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthGrainReverse, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.grainFollow")}
        value={onOff(v.synthGrainFollow)}
        onDec={() => s.synthGrainFollow(false)}
        onInc={() => s.synthGrainFollow(true)}
      />
      <h3 className={heading}>{t("dial.synth.section.samples")}</h3>
      <SampleLibrary synth={synth} />
      <h3 className={heading}>{t("dial.synth.section.equalizer")}</h3>
      <EqualizerCurve settings={v} />
      <SettingRow
        label={t("dial.synth.eqLowCut")}
        mode="number"
        value={`${v.synthEqLowCut} Hz`}
        rawValue={v.synthEqLowCut}
        onSet={(v) => s.synthEqLowCut(Math.min(500, Math.max(20, v)))}
        min={20}
        max={500}
        step={5}
        {...number(s.synthEqLowCut, 20, 500, 5)}
      />
      <SettingRow
        label={t("dial.synth.eqLow")}
        mode="number"
        value={db(v.synthEqLow)}
        rawValue={v.synthEqLow}
        onSet={(v) => s.synthEqLow(Math.min(18, Math.max(-18, v)))}
        min={-18}
        max={18}
        step={0.5}
        {...number(s.synthEqLow, -18, 18, 0.5)}
      />
      <SettingRow
        label={t("dial.synth.eqLowMid")}
        mode="number"
        value={db(v.synthEqLowMid)}
        rawValue={v.synthEqLowMid}
        onSet={(v) => s.synthEqLowMid(Math.min(18, Math.max(-18, v)))}
        min={-18}
        max={18}
        step={0.5}
        {...number(s.synthEqLowMid, -18, 18, 0.5)}
      />
      <SettingRow
        label={t("dial.synth.eqMid")}
        mode="number"
        value={db(v.synthEqMid)}
        rawValue={v.synthEqMid}
        onSet={(v) => s.synthEqMid(Math.min(18, Math.max(-18, v)))}
        min={-18}
        max={18}
        step={0.5}
        {...number(s.synthEqMid, -18, 18, 0.5)}
      />
      <SettingRow
        label={t("dial.synth.eqHighMid")}
        mode="number"
        value={db(v.synthEqHighMid)}
        rawValue={v.synthEqHighMid}
        onSet={(v) => s.synthEqHighMid(Math.min(18, Math.max(-18, v)))}
        min={-18}
        max={18}
        step={0.5}
        {...number(s.synthEqHighMid, -18, 18, 0.5)}
      />
      <SettingRow
        label={t("dial.synth.eqHigh")}
        mode="number"
        value={db(v.synthEqHigh)}
        rawValue={v.synthEqHigh}
        onSet={(v) => s.synthEqHigh(Math.min(18, Math.max(-18, v)))}
        min={-18}
        max={18}
        step={0.5}
        {...number(s.synthEqHigh, -18, 18, 0.5)}
      />
      <button type="button" className={PILL} onClick={() => synth.patch(EQUALIZER_FLAT)}>
        {t("dial.synth.eqFlat")}
      </button>
      <h3 className={heading}>{t("dial.synth.section.impulse")}</h3>
      <p className={hint}>{t("dial.synth.irHint")}</p>
      <SettingRow
        label={t("dial.synth.irMix")}
        mode="number"
        value={percent(v.synthIrMix)}
        rawValue={v.synthIrMix}
        onSet={(v) => s.synthIrMix(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthIrMix, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.irSource")}
        {...list(IMPULSE_SOURCES, v.synthIrSource, s.synthIrSource, (x) =>
          t(`dial.synth.irSourceValue.${x}`),
        )}
      />
      {v.synthIrSource === "noise" ? (
        <SettingRow
          label={t("dial.synth.irNoise")}
          {...list(NOISE_COLORS, v.synthIrNoise, s.synthIrNoise, (x) =>
            t(`dial.synth.irNoiseValue.${x}`),
          )}
        />
      ) : (
        <SamplePicker
          label={t("dial.synth.irSample")}
          value={v.synthIrSample}
          onPick={s.synthIrSample}
        />
      )}
      <SettingRow
        label={t("dial.synth.irLength")}
        mode="number"
        value={`${v.synthIrLength} s`}
        rawValue={v.synthIrLength}
        onSet={(v) => s.synthIrLength(Math.min(10, Math.max(0.05, v)))}
        min={0.05}
        max={10}
        step={0.05}
        {...number(s.synthIrLength, 0.05, 10, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.irDecay")}
        mode="number"
        value={percent(v.synthIrDecay)}
        rawValue={v.synthIrDecay}
        onSet={(v) => s.synthIrDecay(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthIrDecay, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.irDamping")}
        mode="number"
        value={percent(v.synthIrDamping)}
        rawValue={v.synthIrDamping}
        onSet={(v) => s.synthIrDamping(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthIrDamping, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.irPreDelay")}
        mode="number"
        value={`${v.synthIrPreDelay} ms`}
        rawValue={v.synthIrPreDelay}
        onSet={(v) => s.synthIrPreDelay(Math.min(500, Math.max(0, v)))}
        min={0}
        max={500}
        step={5}
        {...number(s.synthIrPreDelay, 0, 500, 5)}
      />
      <SettingRow
        label={t("dial.synth.irReverse")}
        value={onOff(v.synthIrReverse)}
        onDec={() => s.synthIrReverse(false)}
        onInc={() => s.synthIrReverse(true)}
      />
      <h3 className={heading}>{t("dial.synth.section.room")}</h3>
      <p className={hint}>{t("dial.synth.roomHint")}</p>
      <SettingRow
        label={t("dial.synth.roomTime")}
        mode="number"
        value={`${v.synthRoomTime} s`}
        rawValue={v.synthRoomTime}
        onSet={(v) => s.synthRoomTime(Math.min(15, Math.max(0.2, v)))}
        min={0.2}
        max={15}
        step={0.1}
        {...number(s.synthRoomTime, 0.2, 15, 0.1)}
      />
      <SettingRow
        label={t("dial.synth.roomSize")}
        mode="number"
        value={percent(v.synthRoomSize)}
        rawValue={v.synthRoomSize}
        onSet={(v) => s.synthRoomSize(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthRoomSize, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.roomDamping")}
        mode="number"
        value={percent(v.synthRoomDamping)}
        rawValue={v.synthRoomDamping}
        onSet={(v) => s.synthRoomDamping(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthRoomDamping, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.roomPreDelay")}
        mode="number"
        value={`${v.synthRoomPreDelay} ms`}
        rawValue={v.synthRoomPreDelay}
        onSet={(v) => s.synthRoomPreDelay(Math.min(250, Math.max(0, v)))}
        min={0}
        max={250}
        step={5}
        {...number(s.synthRoomPreDelay, 0, 250, 5)}
      />
      <h3 className={heading}>{t("dial.synth.section.gestures")}</h3>
      <p className={hint}>{t("dial.synth.gesturesHint")}</p>
      <SettingRow
        label={t("dial.synth.pinchVolume")}
        {...list(GESTURE_TARGETS, v.synthPinchVolume, s.synthPinchVolume, (x) =>
          t(`dial.synth.target.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.synth.pinchPitch")}
        {...list(GESTURE_TARGETS, v.synthPinchPitch, s.synthPinchPitch, (x) =>
          t(`dial.synth.target.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.synth.tiltPitch")}
        {...list(GESTURE_TARGETS, v.synthTiltPitch, s.synthTiltPitch, (x) =>
          t(`dial.synth.target.${x}`),
        )}
      />
      <SettingRow
        label={t("dial.synth.gestureAmount")}
        mode="number"
        value={percent(v.synthGestureAmount)}
        rawValue={v.synthGestureAmount}
        onSet={(v) => s.synthGestureAmount(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthGestureAmount, 0, 1, 0.05)}
      />
      <h3 className={heading}>{t("dial.synth.section.keys")}</h3>
      <SettingRow
        label={t("dial.synth.keysOn")}
        value={onOff(v.synthKeysOn)}
        onDec={() => s.synthKeysOn(false)}
        onInc={() => s.synthKeysOn(true)}
      />
      <p className={hint}>{t("dial.synth.keysHint")}</p>
      <SettingRow
        label={t("dial.synth.keysLevel")}
        mode="number"
        value={percent(v.synthKeysLevel)}
        rawValue={v.synthKeysLevel}
        onSet={(v) => s.synthKeysLevel(Math.min(1, Math.max(0, v)))}
        min={0}
        max={1}
        step={0.05}
        {...number(s.synthKeysLevel, 0, 1, 0.05)}
      />
      <SettingRow
        label={t("dial.synth.keysBase")}
        mode="number"
        value={noteName(v.synthKeysBase)}
        rawValue={v.synthKeysBase}
        onSet={(v) => s.synthKeysBase(Math.round(Math.min(96, Math.max(24, v))))}
        min={24}
        max={96}
        step={12}
        {...number(s.synthKeysBase, 24, 96, 12)}
      />
      <SettingRow
        label={t("dial.synth.keysAttack")}
        mode="number"
        value={`${v.synthKeysAttack} ms`}
        rawValue={v.synthKeysAttack}
        onSet={(v) => s.synthKeysAttack(Math.min(2000, Math.max(0, v)))}
        min={0}
        max={2000}
        step={5}
        {...number(s.synthKeysAttack, 0, 2000, 5)}
      />
      <SettingRow
        label={t("dial.synth.keysRelease")}
        mode="number"
        value={`${v.synthKeysRelease} ms`}
        rawValue={v.synthKeysRelease}
        onSet={(v) => s.synthKeysRelease(Math.min(5000, Math.max(10, v)))}
        min={10}
        max={5000}
        step={10}
        {...number(s.synthKeysRelease, 10, 5000, 10)}
      />
    </>
  );
}
