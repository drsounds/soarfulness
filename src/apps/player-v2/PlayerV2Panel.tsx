import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { ASTRAL_BODY_AVAILABLE } from "./astralAvailable";
import { SWING_JOG_BASE_HZ } from "./animation";
import { naturalFloatEyeAboveWater } from "./bodyPhysics";
import { PLAYER_V2_SUIT_PATTERNS, type PlayerV2Settings } from "./settings";

// SPELARE V2 dials, under BADARE: the switch, the astral body (web only:
// native builds have none, see astralAvailable.ts), the bathing
// suit (color, pattern), the float belt (on/off, depth, color), the swing
// harness and, with the belt off, natural buoyancy and swimming.

const pct = (v: number) => `${Math.round(v * 100)}%`;

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="my-1 flex items-center justify-between gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
      <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
      />
    </label>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <div className="mt-2 mb-1 text-center text-[9px] font-light tracking-[0.28em] ui-ink-faint">
      {children}
    </div>
  );
}

export function PlayerV2Panel({ playerV2 }: { playerV2: AppSettingsHandle<PlayerV2Settings> }) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const v = playerV2.values;
  const s = playerV2.setters;
  const patternIdx = Math.max(0, PLAYER_V2_SUIT_PATTERNS.indexOf(v.playerV2SuitPattern));
  const patternLabels = PLAYER_V2_SUIT_PATTERNS.map((p) => t(`playerV2.pattern.${p}`));
  const cyclePattern = (dir: number) =>
    s.playerV2SuitPattern(
      PLAYER_V2_SUIT_PATTERNS[
        (patternIdx + dir + PLAYER_V2_SUIT_PATTERNS.length) % PLAYER_V2_SUIT_PATTERNS.length
      ],
    );
  const floatAt = naturalFloatEyeAboveWater(v.playerV2Height, v.playerV2Buoyancy);

  return (
    <>
      <Findable label={t("playerV2.title")}>
        <div className="pt-4 pb-1 text-[10px] font-light tracking-[0.28em] ui-ink-muted">
          {t("playerV2.title")}
        </div>
      </Findable>
      <SettingRow
        label={t("playerV2.on")}
        value={onOff(v.playerV2On)}
        onDec={() => s.playerV2On(false)}
        onInc={() => s.playerV2On(true)}
      />
      {v.playerV2On && (
        <>
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t("playerV2.hint")}
            {ASTRAL_BODY_AVAILABLE && <> {t("playerV2.hintBody")}</>}
          </p>
          <SettingRow
            label={t("playerV2.viewDistance")}
            mode="number"
            value={
              v.playerV2ViewDistance > 0.01
                ? `${v.playerV2ViewDistance.toFixed(1)} m`
                : t("playerV2.firstPerson")
            }
            rawValue={v.playerV2ViewDistance}
            onSet={(x) => s.playerV2ViewDistance(Math.max(0, x))}
            min={0}
            max={10}
            step={0.5}
            onDec={() => s.playerV2ViewDistance((x) => Math.max(0, +(x - 0.5).toFixed(1)))}
            onInc={() => s.playerV2ViewDistance((x) => Math.min(10, +(x + 0.5).toFixed(1)))}
          />

          <SettingRow
            label={t("playerV2.height")}
            mode="number"
            value={`${v.playerV2Height.toFixed(2)} m`}
            rawValue={v.playerV2Height}
            onSet={(x) => s.playerV2Height(Math.max(0.5, Math.min(3, x)))}
            min={1}
            max={2.2}
            step={0.05}
            onDec={() => s.playerV2Height((x) => Math.max(0.5, +(x - 0.05).toFixed(2)))}
            onInc={() => s.playerV2Height((x) => Math.min(3, +(x + 0.05).toFixed(2)))}
          />
          {ASTRAL_BODY_AVAILABLE && (
            <>
              <Heading>{t("playerV2.bodyHeading")}</Heading>
              <ColorRow
                label={t("playerV2.bodyColor")}
                value={v.playerV2BodyColor}
                onChange={(c) => s.playerV2BodyColor(c)}
              />
              <SettingRow
                label={t("playerV2.bodyOpacity")}
                mode="number"
                value={pct(v.playerV2BodyOpacity)}
                rawValue={v.playerV2BodyOpacity}
                onSet={(x) => s.playerV2BodyOpacity(Math.max(0, Math.min(1, x)))}
                min={0}
                max={1}
                step={0.05}
                onDec={() => s.playerV2BodyOpacity((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
                onInc={() => s.playerV2BodyOpacity((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
              />
              <SettingRow
                label={t("playerV2.glow")}
                mode="number"
                value={pct(v.playerV2Glow)}
                rawValue={v.playerV2Glow}
                onSet={(x) => s.playerV2Glow(Math.max(0, x))}
                min={0}
                max={3}
                step={0.1}
                onDec={() => s.playerV2Glow((x) => Math.max(0, +(x - 0.1).toFixed(2)))}
                onInc={() => s.playerV2Glow((x) => Math.min(3, +(x + 0.1).toFixed(2)))}
              />
            </>
          )}

          <Heading>{t("playerV2.suitHeading")}</Heading>
          <ColorRow
            label={t("playerV2.suitColor")}
            value={v.playerV2SuitColor}
            onChange={(c) => s.playerV2SuitColor(c)}
          />
          <SettingRow
            label={t("playerV2.suitPattern")}
            value={patternLabels[patternIdx]}
            onDec={() => cyclePattern(-1)}
            onInc={() => cyclePattern(1)}
            options={patternLabels}
            selectedIndex={patternIdx}
            onSelectIndex={(i) => s.playerV2SuitPattern(PLAYER_V2_SUIT_PATTERNS[i])}
          />
          {v.playerV2SuitPattern !== "plain" && (
            <>
              <ColorRow
                label={t("playerV2.suitPatternColor")}
                value={v.playerV2SuitPatternColor}
                onChange={(c) => s.playerV2SuitPatternColor(c)}
              />
              <SettingRow
                label={t("playerV2.suitPatternScale")}
                mode="number"
                value={`${v.playerV2SuitPatternScale.toFixed(1)}×`}
                rawValue={v.playerV2SuitPatternScale}
                onSet={(x) => s.playerV2SuitPatternScale(Math.max(0.1, x))}
                min={0.2}
                max={5}
                step={0.1}
                onDec={() =>
                  s.playerV2SuitPatternScale((x) => Math.max(0.1, +(x - 0.1).toFixed(1)))
                }
                onInc={() => s.playerV2SuitPatternScale((x) => Math.min(5, +(x + 0.1).toFixed(1)))}
              />
            </>
          )}

          <Heading>{t("playerV2.beltHeading")}</Heading>
          <SettingRow
            label={t("playerV2.beltOn")}
            value={onOff(v.playerV2BeltOn)}
            onDec={() => s.playerV2BeltOn(false)}
            onInc={() => s.playerV2BeltOn(true)}
          />
          {v.playerV2BeltOn ? (
            <>
              <SettingRow
                label={t("playerV2.beltDepth")}
                mode="number"
                value={`${v.playerV2BeltDepth.toFixed(2)} m`}
                rawValue={v.playerV2BeltDepth}
                onSet={(x) => s.playerV2BeltDepth(x)}
                min={0}
                max={1.2}
                step={0.05}
                onDec={() => s.playerV2BeltDepth((x) => +(x - 0.05).toFixed(2))}
                onInc={() => s.playerV2BeltDepth((x) => +(x + 0.05).toFixed(2))}
              />
              <ColorRow
                label={t("playerV2.beltColor")}
                value={v.playerV2BeltColor}
                onChange={(c) => s.playerV2BeltColor(c)}
              />
            </>
          ) : (
            <>
              <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
                {t("playerV2.beltOffHint")}
              </p>
              <SettingRow
                label={t("playerV2.buoyancy")}
                mode="number"
                value={`${v.playerV2Buoyancy > 0 ? "+" : ""}${(v.playerV2Buoyancy * 100).toFixed(1)}% · ${
                  floatAt === null
                    ? v.playerV2Buoyancy < 0
                      ? t("playerV2.sinks")
                      : t("playerV2.hovers")
                    : t("playerV2.floats")
                }`}
                rawValue={v.playerV2Buoyancy}
                onSet={(x) => s.playerV2Buoyancy(Math.max(-0.5, Math.min(0.5, x)))}
                min={-0.1}
                max={0.1}
                step={0.005}
                onDec={() => s.playerV2Buoyancy((x) => Math.max(-0.5, +(x - 0.005).toFixed(3)))}
                onInc={() => s.playerV2Buoyancy((x) => Math.min(0.5, +(x + 0.005).toFixed(3)))}
              />
              <SettingRow
                label={t("playerV2.swimSpeed")}
                mode="number"
                value={`${v.playerV2SwimSpeed.toFixed(1)} m/s`}
                rawValue={v.playerV2SwimSpeed}
                onSet={(x) => s.playerV2SwimSpeed(Math.max(0, x))}
                min={0}
                max={5}
                step={0.1}
                onDec={() => s.playerV2SwimSpeed((x) => Math.max(0, +(x - 0.1).toFixed(1)))}
                onInc={() => s.playerV2SwimSpeed((x) => Math.min(5, +(x + 0.1).toFixed(1)))}
              />
              <SettingRow
                label={t("playerV2.waterDrag")}
                mode="number"
                value={pct(v.playerV2WaterDrag)}
                rawValue={v.playerV2WaterDrag}
                onSet={(x) => s.playerV2WaterDrag(Math.max(0, x))}
                min={0}
                max={4}
                step={0.1}
                onDec={() => s.playerV2WaterDrag((x) => Math.max(0, +(x - 0.1).toFixed(1)))}
                onInc={() => s.playerV2WaterDrag((x) => Math.min(4, +(x + 0.1).toFixed(1)))}
              />
            </>
          )}

          <Heading>{t("playerV2.harnessHeading")}</Heading>
          <SettingRow
            label={t("playerV2.harnessOn")}
            value={onOff(v.playerV2HarnessOn)}
            onDec={() => s.playerV2HarnessOn(false)}
            onInc={() => s.playerV2HarnessOn(true)}
          />
          {v.playerV2HarnessOn && (
            <ColorRow
              label={t("playerV2.harnessColor")}
              value={v.playerV2HarnessColor}
              onChange={(c) => s.playerV2HarnessColor(c)}
            />
          )}
          <SettingRow
            label={t("playerV2.swingJogOn")}
            value={onOff(v.playerV2SwingJogOn)}
            onDec={() => s.playerV2SwingJogOn(false)}
            onInc={() => s.playerV2SwingJogOn(true)}
          />
          {v.playerV2SwingJogOn && (
            <>
              <SettingRow
                label={t("playerV2.swingJogSpeed")}
                mode="number"
                value={`${(v.playerV2SwingJogSpeed * SWING_JOG_BASE_HZ).toFixed(2)} /s`}
                rawValue={v.playerV2SwingJogSpeed}
                onSet={(x) => s.playerV2SwingJogSpeed(Math.max(0, Math.min(5, x)))}
                min={0}
                max={3}
                step={0.1}
                onDec={() => s.playerV2SwingJogSpeed((x) => Math.max(0, +(x - 0.1).toFixed(1)))}
                onInc={() => s.playerV2SwingJogSpeed((x) => Math.min(5, +(x + 0.1).toFixed(1)))}
              />
              <SettingRow
                label={t("playerV2.swingJogIntensity")}
                mode="number"
                value={pct(v.playerV2SwingJogIntensity)}
                rawValue={v.playerV2SwingJogIntensity}
                onSet={(x) => s.playerV2SwingJogIntensity(Math.max(0, Math.min(2.5, x)))}
                min={0}
                max={2.5}
                step={0.1}
                onDec={() => s.playerV2SwingJogIntensity((x) => Math.max(0, +(x - 0.1).toFixed(1)))}
                onInc={() =>
                  s.playerV2SwingJogIntensity((x) => Math.min(2.5, +(x + 0.1).toFixed(1)))
                }
              />
              <SettingRow
                label={t("playerV2.swingJogSlowBottom")}
                mode="number"
                value={pct(v.playerV2SwingJogSlowBottom)}
                rawValue={v.playerV2SwingJogSlowBottom}
                onSet={(x) => s.playerV2SwingJogSlowBottom(Math.max(0, Math.min(1, x)))}
                min={0}
                max={1}
                step={0.05}
                onDec={() =>
                  s.playerV2SwingJogSlowBottom((x) => Math.max(0, +(x - 0.05).toFixed(2)))
                }
                onInc={() =>
                  s.playerV2SwingJogSlowBottom((x) => Math.min(1, +(x + 0.05).toFixed(2)))
                }
              />
              <SettingRow
                label={t("playerV2.swingJogSlowTop")}
                mode="number"
                value={pct(v.playerV2SwingJogSlowTop)}
                rawValue={v.playerV2SwingJogSlowTop}
                onSet={(x) => s.playerV2SwingJogSlowTop(Math.max(0, Math.min(1, x)))}
                min={0}
                max={1}
                step={0.05}
                onDec={() => s.playerV2SwingJogSlowTop((x) => Math.max(0, +(x - 0.05).toFixed(2)))}
                onInc={() => s.playerV2SwingJogSlowTop((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
