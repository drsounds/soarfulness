import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { sourceOf, touchOnly, type ThereminSettings } from "@/apps/theremin/settings";
import { useBodyminStatus } from "./bodyminLink";
import { BODYMIN_INPUTS, BODYMIN_STEPS, type BodyminSettings } from "./settings";

// Bodymin dials. Reads and writes the app's settings handle
// (`useAppSettings(BODYMIN_DEFAULTS, ...)` in routes/index.tsx).

const clamp01 = (v: number) => Math.min(1, Math.max(0, +v.toFixed(2)));
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function BodyminPanel({
  bodymin,
  theremin,
  chordsOn,
}: {
  bodymin: AppSettingsHandle<BodyminSettings>;
  theremin: ThereminSettings;
  chordsOn: boolean;
}) {
  const { t } = useTranslation();
  const status = useBodyminStatus();
  const b = bodymin.values;
  const s = bodymin.setters;
  const hint =
    "max-w-[16rem] self-center text-center text-[10px] font-light leading-snug ui-ink-faint";
  const onOff = (on: boolean) => (on ? t("common.on") : t("common.off"));
  const step = Math.max(0, BODYMIN_STEPS.indexOf(b.bodyminSteps));
  const toStep = (i: number) =>
    s.bodyminSteps(BODYMIN_STEPS[(i + BODYMIN_STEPS.length) % BODYMIN_STEPS.length]);

  const roaming = sourceOf(theremin) === "roaming";
  const input = Math.max(0, BODYMIN_INPUTS.indexOf(b.bodyminInput));
  const toInput = (i: number) =>
    s.bodyminInput(BODYMIN_INPUTS[(i + BODYMIN_INPUTS.length) % BODYMIN_INPUTS.length]);

  let info = t("dial.bodymin.hint");
  if (!theremin.thereminOn) info = t("dial.bodymin.offHint");
  else if (touchOnly(theremin)) info = t("dial.bodymin.cameraHint");
  else if (status) info = t(`dial.bodymin.status.${status}`);

  return (
    <>
      <SettingRow
        label={t("dial.bodymin.on")}
        value={onOff(b.bodyminOn)}
        onDec={() => s.bodyminOn(false)}
        onInc={() => s.bodyminOn(true)}
      />
      <p className={hint}>{info}</p>
      <p className={hint}>{t("dial.bodymin.how")}</p>
      {roaming && (
        <>
          <SettingRow
            label={t("dial.bodymin.input")}
            value={t(`dial.bodymin.inputValue.${b.bodyminInput}`)}
            options={BODYMIN_INPUTS.map((x) => t(`dial.bodymin.inputValue.${x}`))}
            selectedIndex={input}
            onSelectIndex={toInput}
            onDec={() => toInput(input - 1)}
            onInc={() => toInput(input + 1)}
          />
          <p className={hint}>{t("dial.bodymin.movementHow")}</p>
        </>
      )}
      <SettingRow
        label={t("dial.bodymin.sensitivity")}
        mode="number"
        value={percent(b.bodyminSensitivity)}
        rawValue={b.bodyminSensitivity}
        onSet={(v) => s.bodyminSensitivity(clamp01(v))}
        min={0}
        max={1}
        step={0.05}
        onDec={() => s.bodyminSensitivity((x) => clamp01(x - 0.05))}
        onInc={() => s.bodyminSensitivity((x) => clamp01(x + 0.05))}
      />
      <SettingRow
        label={t("dial.bodymin.still")}
        mode="number"
        value={percent(b.bodyminStill)}
        rawValue={b.bodyminStill}
        onSet={(v) => s.bodyminStill(clamp01(v))}
        min={0}
        max={1}
        step={0.05}
        onDec={() => s.bodyminStill((x) => clamp01(x - 0.05))}
        onInc={() => s.bodyminStill((x) => clamp01(x + 0.05))}
      />
      <SettingRow
        label={t("dial.bodymin.steps")}
        value={t(`dial.bodymin.stepsValue.${b.bodyminSteps}`)}
        options={BODYMIN_STEPS.map((x) => t(`dial.bodymin.stepsValue.${x}`))}
        selectedIndex={step}
        onSelectIndex={toStep}
        onDec={() => toStep(step - 1)}
        onInc={() => toStep(step + 1)}
      />
      {b.bodyminSteps === "chord" && !chordsOn && (
        <p className={hint}>{t("dial.bodymin.chordHint")}</p>
      )}
      <SettingRow
        label={t("dial.bodymin.stepLevel")}
        mode="number"
        value={percent(b.bodyminStepLevel)}
        rawValue={b.bodyminStepLevel}
        onSet={(v) => s.bodyminStepLevel(clamp01(v))}
        min={0}
        max={1}
        step={0.05}
        onDec={() => s.bodyminStepLevel((x) => clamp01(x - 0.05))}
        onInc={() => s.bodyminStepLevel((x) => clamp01(x + 0.05))}
      />
      <SettingRow
        label={t("dial.bodymin.posture")}
        value={onOff(b.bodyminPosture)}
        onDec={() => s.bodyminPosture(false)}
        onInc={() => s.bodyminPosture(true)}
      />
      <SettingRow
        label={t("dial.bodymin.turn")}
        value={onOff(b.bodyminTurn)}
        onDec={() => s.bodyminTurn(false)}
        onInc={() => s.bodyminTurn(true)}
      />
      <SettingRow
        label={t("dial.bodymin.figure")}
        value={onOff(b.bodyminFigure)}
        onDec={() => s.bodyminFigure(false)}
        onInc={() => s.bodyminFigure(true)}
      />
    </>
  );
}
