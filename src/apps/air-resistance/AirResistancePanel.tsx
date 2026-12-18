import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { compassKey, windFromBearing } from "@/apps/wind/wind";
import {
  AIR_MAX_LAYERS,
  AIR_MAX_SPEED,
  defaultAirLayers,
  makeAirLayer,
  type AirLayer,
} from "./airResistance";
import type { AirResistanceSettings } from "./settings";

// LUFTMOTSTÅND dials, under VÄDER right after VIND: on/off, how much your own
// motion counts and from what speed, and the altitude layers (each with its
// own start height, fade-in, speed, direction and gusts).

const norm = (d: number) => ((d % 360) + 360) % 360;
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function AirResistancePanel({
  airResistance,
}: {
  airResistance: AppSettingsHandle<AirResistanceSettings>;
}) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const v = airResistance.values;
  const s = airResistance.setters;
  const layers = v.airResistanceLayers;
  const [selRaw, setSel] = useState(0);
  const sel = Math.min(selRaw, Math.max(0, layers.length - 1));
  const layer = layers[sel] as AirLayer | undefined;

  const patch = (p: Partial<AirLayer>) => {
    if (!layer) return;
    s.airResistanceLayers((ls) => ls.map((l) => (l.id === layer.id ? { ...l, ...p } : l)));
  };
  const add = () => {
    s.airResistanceLayers((ls) => (ls.length >= AIR_MAX_LAYERS ? ls : [...ls, makeAirLayer(ls)]));
    setSel(layers.length);
  };
  const remove = () => {
    if (!layer) return;
    s.airResistanceLayers((ls) => ls.filter((l) => l.id !== layer.id));
    setSel((i) => Math.max(0, i - 1));
  };
  const fromLabel = (bearing: number) => {
    const from = windFromBearing(bearing);
    return `${t(`wind.compass.${compassKey(from)}`)} ${Math.round(from)}°`;
  };
  const btn =
    "rounded-full border ui-line-2 ui-surface px-3 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink transition active:scale-95 disabled:opacity-40";

  return (
    <>
      <Findable label={t("airResistance.title")}>
        <div className="pt-4 pb-1 text-[10px] font-light tracking-[0.28em] ui-ink-muted">
          {t("airResistance.title")}
        </div>
      </Findable>
      <SettingRow
        label={t("airResistance.on")}
        value={onOff(v.airResistanceOn)}
        onDec={() => s.airResistanceOn(false)}
        onInc={() => s.airResistanceOn(true)}
      />
      {v.airResistanceOn && (
        <>
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t("airResistance.hint")}
          </p>
          <SettingRow
            label={t("airResistance.strength")}
            mode="number"
            value={pct(v.airResistanceStrength)}
            rawValue={v.airResistanceStrength}
            onSet={(x) => s.airResistanceStrength(Math.max(0, x))}
            min={0}
            max={3}
            step={0.05}
            onDec={() => s.airResistanceStrength((x) => Math.max(0, +(x - 0.1).toFixed(2)))}
            onInc={() => s.airResistanceStrength((x) => Math.min(3, +(x + 0.1).toFixed(2)))}
          />
          <SettingRow
            label={t("airResistance.threshold")}
            mode="number"
            value={`${v.airResistanceThreshold.toFixed(1)} m/s`}
            rawValue={v.airResistanceThreshold}
            onSet={(x) => s.airResistanceThreshold(Math.max(0, x))}
            min={0}
            max={30}
            step={0.5}
            onDec={() => s.airResistanceThreshold((x) => Math.max(0, +(x - 0.5).toFixed(1)))}
            onInc={() => s.airResistanceThreshold((x) => Math.min(30, +(x + 0.5).toFixed(1)))}
          />
          <SettingRow
            label={t("airResistance.vertical")}
            value={onOff(v.airResistanceVertical)}
            onDec={() => s.airResistanceVertical(false)}
            onInc={() => s.airResistanceVertical(true)}
          />
          <SettingRow
            label={t("airResistance.layers")}
            value={onOff(v.airResistanceLayersOn)}
            onDec={() => s.airResistanceLayersOn(false)}
            onInc={() => s.airResistanceLayersOn(true)}
          />
          {v.airResistanceLayersOn && (
            <>
              <SettingRow
                label={t("airResistance.layersStrength")}
                mode="number"
                value={pct(v.airResistanceLayersStrength)}
                rawValue={v.airResistanceLayersStrength}
                onSet={(x) => s.airResistanceLayersStrength(Math.max(0, x))}
                min={0}
                max={3}
                step={0.05}
                onDec={() =>
                  s.airResistanceLayersStrength((x) => Math.max(0, +(x - 0.1).toFixed(2)))
                }
                onInc={() =>
                  s.airResistanceLayersStrength((x) => Math.min(3, +(x + 0.1).toFixed(2)))
                }
              />
              <Findable label={t("airResistance.layers")}>
                <div className="flex flex-wrap items-center gap-2 py-2">
                  {layers.map((l, i) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setSel(i)}
                      aria-pressed={i === sel}
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-light tracking-[0.15em] tabular-nums transition active:scale-95 ${
                        i === sel
                          ? "ui-line-3 ui-tint-2 ui-ink"
                          : "ui-line-2 ui-surface ui-ink-muted"
                      } ${l.on ? "" : "opacity-50"}`}
                    >
                      {Math.round(l.height)} m · {l.speed.toFixed(0)} m/s
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={add}
                    disabled={layers.length >= AIR_MAX_LAYERS}
                    className={btn}
                  >
                    {t("airResistance.addLayer")}
                  </button>
                </div>
              </Findable>
              {layer && (
                <>
                  <SettingRow
                    label={t("airResistance.layerN", { n: sel + 1 })}
                    value={onOff(layer.on)}
                    onDec={() => patch({ on: false })}
                    onInc={() => patch({ on: true })}
                  />
                  <SettingRow
                    label={t("airResistance.layerHeight")}
                    mode="number"
                    value={`${Math.round(layer.height)} m`}
                    rawValue={layer.height}
                    onSet={(x) => patch({ height: Math.max(0, x) })}
                    min={0}
                    max={3000}
                    step={5}
                    onDec={() => patch({ height: Math.max(0, layer.height - 5) })}
                    onInc={() => patch({ height: layer.height + 5 })}
                  />
                  <SettingRow
                    label={t("airResistance.layerRamp")}
                    mode="number"
                    value={`${Math.round(layer.ramp)} m`}
                    rawValue={layer.ramp}
                    onSet={(x) => patch({ ramp: Math.max(0, x) })}
                    min={0}
                    max={1000}
                    step={5}
                    onDec={() => patch({ ramp: Math.max(0, layer.ramp - 5) })}
                    onInc={() => patch({ ramp: layer.ramp + 5 })}
                  />
                  <SettingRow
                    label={t("airResistance.layerSpeed")}
                    mode="number"
                    value={`${layer.speed.toFixed(1)} m/s`}
                    rawValue={layer.speed}
                    onSet={(x) => patch({ speed: Math.max(0, x) })}
                    min={0}
                    max={AIR_MAX_SPEED}
                    step={0.5}
                    onDec={() => patch({ speed: Math.max(0, +(layer.speed - 1).toFixed(1)) })}
                    onInc={() =>
                      patch({ speed: Math.min(AIR_MAX_SPEED, +(layer.speed + 1).toFixed(1)) })
                    }
                  />
                  <SettingRow
                    label={t("wind.direction")}
                    mode="number"
                    value={`${t("wind.from")} ${fromLabel(layer.bearing)}`}
                    rawValue={windFromBearing(layer.bearing)}
                    onSet={(x) => patch({ bearing: norm(x + 180) })}
                    min={0}
                    max={359}
                    step={1}
                    onDec={() => patch({ bearing: norm(layer.bearing - 5) })}
                    onInc={() => patch({ bearing: norm(layer.bearing + 5) })}
                  />
                  <SettingRow
                    label={t("wind.gust")}
                    mode="number"
                    value={pct(layer.gust)}
                    rawValue={layer.gust}
                    onSet={(x) => patch({ gust: Math.max(0, Math.min(1, x)) })}
                    min={0}
                    max={1}
                    step={0.05}
                    onDec={() => patch({ gust: Math.max(0, +(layer.gust - 0.05).toFixed(2)) })}
                    onInc={() => patch({ gust: Math.min(1, +(layer.gust + 0.05).toFixed(2)) })}
                  />
                </>
              )}
              <div className="flex flex-wrap gap-2 py-2">
                {layer && (
                  <button type="button" onClick={remove} className={btn}>
                    {t("wind.remove")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    s.airResistanceLayers(defaultAirLayers());
                    setSel(0);
                  }}
                  className={btn}
                >
                  {t("airResistance.resetLayers")}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
