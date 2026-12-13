import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import { Findable } from "@/components/settingsNav";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { WAVE_SHAPE_INTERPS, type WaveShapeSettings } from "./settings";
import { WaveCurveEditor } from "./WaveCurveEditor";
import { WAVE_SHAPE_PRESETS } from "./waveCurve";

// VÅGKURVA dials (VÅGOR group). Reads and writes the app's settings handle
// (`useAppSettings(WAVE_SHAPE_DEFAULTS, ...)` in routes/index.tsx).

const pill =
  "rounded-full border px-2.5 py-1 text-[10px] font-light tracking-[0.15em] transition active:scale-95";
const pillIdle = "ui-line-2 ui-surface ui-ink-muted";

export function WaveShapePanel({ waveShape }: { waveShape: AppSettingsHandle<WaveShapeSettings> }) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const { waveShapeOn, waveShapePoints, waveShapeInterp } = waveShape.values;
  const {
    waveShapeOn: setWaveShapeOn,
    waveShapePoints: setWaveShapePoints,
    waveShapeInterp: setWaveShapeInterp,
  } = waveShape.setters;
  const cycleInterp = (step: number) =>
    setWaveShapeInterp(
      (v) =>
        WAVE_SHAPE_INTERPS[
          (Math.max(0, WAVE_SHAPE_INTERPS.indexOf(v)) + step + WAVE_SHAPE_INTERPS.length) %
            WAVE_SHAPE_INTERPS.length
        ],
    );
  return (
    <>
      <SettingRow
        label={t("dial.wave.waveShape")}
        value={onOff(waveShapeOn)}
        onDec={() => setWaveShapeOn(false)}
        onInc={() => setWaveShapeOn(true)}
      />
      {waveShapeOn && (
        <>
          <SettingRow
            label={t("dial.wave.waveShapeInterp")}
            value={t(`dial.wave.waveShapeInterpValue.${waveShapeInterp}`)}
            options={WAVE_SHAPE_INTERPS.map((m) => t(`dial.wave.waveShapeInterpValue.${m}`))}
            selectedIndex={Math.max(0, WAVE_SHAPE_INTERPS.indexOf(waveShapeInterp))}
            onSelectIndex={(i) => setWaveShapeInterp(WAVE_SHAPE_INTERPS[i])}
            onDec={() => cycleInterp(-1)}
            onInc={() => cycleInterp(1)}
          />
          <Findable label={t("dial.wave.waveShape")}>
            <WaveCurveEditor
              points={waveShapePoints}
              interp={waveShapeInterp}
              onChange={setWaveShapePoints}
            />
            <div className="flex flex-wrap gap-1.5 px-1 pb-1">
              {WAVE_SHAPE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${pill} ${pillIdle}`}
                  onClick={() => {
                    setWaveShapePoints(p.points.map((q) => ({ ...q })));
                    setWaveShapeInterp(p.interp);
                  }}
                >
                  {t(`waveShape.preset.${p.id}`)}
                </button>
              ))}
            </div>
          </Findable>
        </>
      )}
    </>
  );
}
