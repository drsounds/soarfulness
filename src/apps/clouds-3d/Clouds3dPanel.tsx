import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { CloudMaskEditor } from "./CloudMaskEditor";
import {
  CLOUD_ALTITUDE_RANGE,
  CLOUD_BRIGHTNESS_RANGE,
  CLOUD_COUNT_RANGE,
  CLOUD_MAX_LAYERS,
  CLOUD_SIZE_RANGE,
  CLOUD_THICKNESS_RANGE,
  DEFAULT_CLOUD_STYLE,
  makeCustomCloudLayer,
  type Cloud3dStyle,
} from "./cloudLayers";
import {
  BUILT_IN_CLOUD_LAYERS,
  CLOUD_LAYER_ON_KEY,
  CLOUD_LAYER_STYLE_KEY,
  type BuiltInCloudLayer,
  type Clouds3dSettings,
} from "./settings";

// 3D-MOLN dials, under MOLN: pick a layer (the four built-in puff layers and
// the user's own MOLNLAGER), then set whether it shows, whether it shows
// without its flat layer, its size, amount, height, colors, shading,
// opacity and the painted structure map.

type Sel = { kind: "built"; id: BuiltInCloudLayer } | { kind: "own"; id: string };

const clamp = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, v));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const times = (v: number) => `${v.toFixed(2)}x`;
const r2 = (v: number) => +v.toFixed(2);

const LAYER_LABEL: Record<BuiltInCloudLayer, string> = {
  sky: "dial.env.skyClouds3d",
  extend: "clouds3d.extend",
  mid: "dial.env.midClouds3d",
  bottom: "dial.env.bottomClouds3d",
};

export function Clouds3dPanel({ clouds3d }: { clouds3d: AppSettingsHandle<Clouds3dSettings> }) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const v = clouds3d.values;
  const s = clouds3d.setters;
  const own = v.clouds3dLayers;
  const [selRaw, setSel] = useState<Sel>({ kind: "built", id: "sky" });
  const sel: Sel =
    selRaw.kind === "own" && !own.some((l) => l.id === selRaw.id)
      ? { kind: "built", id: "sky" }
      : selRaw;
  const ownIndex = sel.kind === "own" ? own.findIndex((l) => l.id === sel.id) : -1;
  const ownLayer = ownIndex >= 0 ? own[ownIndex] : null;
  const style: Cloud3dStyle =
    sel.kind === "built" ? v[CLOUD_LAYER_STYLE_KEY[sel.id]] : (ownLayer ?? DEFAULT_CLOUD_STYLE);

  const patchStyle = (p: Partial<Cloud3dStyle>) => {
    if (sel.kind === "built") {
      s[CLOUD_LAYER_STYLE_KEY[sel.id]]((cur) => ({ ...cur, ...p }));
    } else {
      s.clouds3dLayers((ls) => ls.map((l) => (l.id === sel.id ? { ...l, ...p } : l)));
    }
  };
  const patchOwn = (p: Partial<(typeof own)[number]>) => {
    if (sel.kind !== "own") return;
    s.clouds3dLayers((ls) => ls.map((l) => (l.id === sel.id ? { ...l, ...p } : l)));
  };
  const add = () => {
    if (own.length >= CLOUD_MAX_LAYERS) return;
    const layer = makeCustomCloudLayer(own);
    s.clouds3dLayers((ls) => [...ls, layer]);
    setSel({ kind: "own", id: layer.id });
  };
  const remove = () => {
    if (sel.kind !== "own") return;
    s.clouds3dLayers((ls) => ls.filter((l) => l.id !== sel.id));
    setSel({ kind: "built", id: "sky" });
  };

  const chip = (on: boolean, dim: boolean) =>
    `rounded-full border px-2.5 py-1 text-[10px] font-light tracking-[0.15em] tabular-nums transition active:scale-95 ${
      on ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink-muted"
    } ${dim ? "opacity-50" : ""}`;
  const btn =
    "rounded-full border ui-line-2 ui-surface px-3 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink transition active:scale-95 disabled:opacity-40";
  const colorRow = (label: string, value: string, onPick: (c: string) => void) => (
    <Findable label={label}>
      <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
        <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">{label}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onPick(e.target.value)}
          className="ml-auto h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
        />
      </label>
    </Findable>
  );
  const builtOn = (id: BuiltInCloudLayer) => v[CLOUD_LAYER_ON_KEY[id]];

  return (
    <>
      <Findable label={t("clouds3d.title")}>
        <div className="pt-4 pb-1 text-[10px] font-light tracking-[0.28em] ui-ink-muted">
          {t("clouds3d.title")}
        </div>
      </Findable>
      <SettingRow
        label={t("dial.env.skyClouds3d")}
        value={onOff(v.skyClouds3d)}
        onDec={() => s.skyClouds3d(false)}
        onInc={() => s.skyClouds3d(true)}
      />
      <SettingRow
        label={t("clouds3d.extend")}
        value={onOff(v.extendClouds3d)}
        onDec={() => s.extendClouds3d(false)}
        onInc={() => s.extendClouds3d(true)}
      />
      <SettingRow
        label={t("dial.env.midClouds3d")}
        value={onOff(v.midClouds3d)}
        onDec={() => s.midClouds3d(false)}
        onInc={() => s.midClouds3d(true)}
      />
      <SettingRow
        label={t("dial.env.bottomClouds3d")}
        value={onOff(v.bottomClouds3d)}
        onDec={() => s.bottomClouds3d(false)}
        onInc={() => s.bottomClouds3d(true)}
      />
      <Findable label={t("clouds3d.layers")}>
        <div className="pt-3 text-[9px] font-light tracking-[0.28em] ui-ink-muted">
          {t("clouds3d.layers")}
        </div>
        <div className="flex flex-wrap items-center gap-2 py-2">
          {BUILT_IN_CLOUD_LAYERS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSel({ kind: "built", id })}
              aria-pressed={sel.kind === "built" && sel.id === id}
              className={chip(sel.kind === "built" && sel.id === id, !builtOn(id))}
            >
              {t(LAYER_LABEL[id])}
            </button>
          ))}
          {own.map((l, i) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setSel({ kind: "own", id: l.id })}
              aria-pressed={sel.kind === "own" && sel.id === l.id}
              className={chip(sel.kind === "own" && sel.id === l.id, !l.on)}
            >
              <span
                className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                style={{ background: l.color }}
              />
              {t("clouds3d.ownN", { n: i + 1 })} · {Math.round(l.altitude)} m
            </button>
          ))}
          <button
            type="button"
            onClick={add}
            disabled={own.length >= CLOUD_MAX_LAYERS}
            className={btn}
          >
            {t("clouds3d.addLayer")}
          </button>
        </div>
      </Findable>

      {sel.kind === "built" && (
        <>
          <SettingRow
            label={t("clouds3d.standalone")}
            value={onOff(style.standalone)}
            onDec={() => patchStyle({ standalone: false })}
            onInc={() => patchStyle({ standalone: true })}
          />
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t(sel.id === "extend" ? "clouds3d.standaloneHintExtend" : "clouds3d.standaloneHint")}
          </p>
        </>
      )}

      {ownLayer && (
        <>
          <SettingRow
            label={t("clouds3d.ownN", { n: ownIndex + 1 })}
            value={onOff(ownLayer.on)}
            onDec={() => patchOwn({ on: false })}
            onInc={() => patchOwn({ on: true })}
          />
          <SettingRow
            label={t("clouds3d.altitude")}
            mode="number"
            value={`${Math.round(ownLayer.altitude)} m`}
            rawValue={ownLayer.altitude}
            onSet={(x) => patchOwn({ altitude: clamp(Math.round(x), CLOUD_ALTITUDE_RANGE) })}
            min={CLOUD_ALTITUDE_RANGE[0]}
            max={CLOUD_ALTITUDE_RANGE[1]}
            step={50}
            onDec={() =>
              patchOwn({ altitude: clamp(ownLayer.altitude - 50, CLOUD_ALTITUDE_RANGE) })
            }
            onInc={() =>
              patchOwn({ altitude: clamp(ownLayer.altitude + 50, CLOUD_ALTITUDE_RANGE) })
            }
          />
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t("clouds3d.altitudeHint")}
          </p>
          <SettingRow
            label={t("clouds3d.flat")}
            value={onOff(ownLayer.flat)}
            onDec={() => patchOwn({ flat: false })}
            onInc={() => patchOwn({ flat: true })}
          />
          <SettingRow
            label={t("clouds3d.puffs")}
            value={onOff(ownLayer.puffs)}
            onDec={() => patchOwn({ puffs: false })}
            onInc={() => patchOwn({ puffs: true })}
          />
        </>
      )}

      <SettingRow
        label={t("clouds3d.size")}
        mode="number"
        value={times(style.size)}
        rawValue={style.size}
        onSet={(x) => patchStyle({ size: clamp(x, CLOUD_SIZE_RANGE) })}
        min={CLOUD_SIZE_RANGE[0]}
        max={CLOUD_SIZE_RANGE[1]}
        step={0.1}
        onDec={() => patchStyle({ size: clamp(r2(style.size - 0.1), CLOUD_SIZE_RANGE) })}
        onInc={() => patchStyle({ size: clamp(r2(style.size + 0.1), CLOUD_SIZE_RANGE) })}
      />
      <SettingRow
        label={t("clouds3d.count")}
        mode="number"
        value={times(style.count)}
        rawValue={style.count}
        onSet={(x) => patchStyle({ count: clamp(x, CLOUD_COUNT_RANGE) })}
        min={CLOUD_COUNT_RANGE[0]}
        max={CLOUD_COUNT_RANGE[1]}
        step={0.1}
        onDec={() => patchStyle({ count: clamp(r2(style.count - 0.1), CLOUD_COUNT_RANGE) })}
        onInc={() => patchStyle({ count: clamp(r2(style.count + 0.1), CLOUD_COUNT_RANGE) })}
      />
      <div className="flex flex-wrap gap-2 py-1">
        <button
          type="button"
          className={btn}
          onClick={() =>
            patchStyle({
              size: clamp(r2(style.size * 0.7), CLOUD_SIZE_RANGE),
              count: clamp(r2(style.count * 1.5), CLOUD_COUNT_RANGE),
            })
          }
        >
          {t("clouds3d.smallerMore")}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() =>
            patchStyle({
              size: clamp(r2(style.size / 0.7), CLOUD_SIZE_RANGE),
              count: clamp(r2(style.count / 1.5), CLOUD_COUNT_RANGE),
            })
          }
        >
          {t("clouds3d.largerFewer")}
        </button>
      </div>
      <SettingRow
        label={t("clouds3d.thickness")}
        mode="number"
        value={times(style.thickness)}
        rawValue={style.thickness}
        onSet={(x) => patchStyle({ thickness: clamp(x, CLOUD_THICKNESS_RANGE) })}
        min={CLOUD_THICKNESS_RANGE[0]}
        max={CLOUD_THICKNESS_RANGE[1]}
        step={0.1}
        onDec={() =>
          patchStyle({ thickness: clamp(r2(style.thickness - 0.1), CLOUD_THICKNESS_RANGE) })
        }
        onInc={() =>
          patchStyle({ thickness: clamp(r2(style.thickness + 0.1), CLOUD_THICKNESS_RANGE) })
        }
      />
      {colorRow(t("clouds3d.color"), style.color, (c) => patchStyle({ color: c }))}
      {colorRow(t("clouds3d.shadeColor"), style.shadeColor, (c) => patchStyle({ shadeColor: c }))}
      <SettingRow
        label={t("clouds3d.shading")}
        mode="number"
        value={pct(style.shading)}
        rawValue={style.shading}
        onSet={(x) => patchStyle({ shading: clamp(x, [0, 1]) })}
        min={0}
        max={1}
        step={0.05}
        onDec={() => patchStyle({ shading: clamp(r2(style.shading - 0.05), [0, 1]) })}
        onInc={() => patchStyle({ shading: clamp(r2(style.shading + 0.05), [0, 1]) })}
      />
      <SettingRow
        label={t("clouds3d.brightness")}
        mode="number"
        value={pct(style.brightness)}
        rawValue={style.brightness}
        onSet={(x) => patchStyle({ brightness: clamp(x, CLOUD_BRIGHTNESS_RANGE) })}
        min={CLOUD_BRIGHTNESS_RANGE[0]}
        max={CLOUD_BRIGHTNESS_RANGE[1]}
        step={0.05}
        onDec={() =>
          patchStyle({ brightness: clamp(r2(style.brightness - 0.05), CLOUD_BRIGHTNESS_RANGE) })
        }
        onInc={() =>
          patchStyle({ brightness: clamp(r2(style.brightness + 0.05), CLOUD_BRIGHTNESS_RANGE) })
        }
      />
      <SettingRow
        label={t("clouds3d.opacity")}
        mode="number"
        value={pct(style.opacity)}
        rawValue={style.opacity}
        onSet={(x) => patchStyle({ opacity: clamp(x, [0, 1]) })}
        min={0}
        max={1}
        step={0.05}
        onDec={() => patchStyle({ opacity: clamp(r2(style.opacity - 0.05), [0, 1]) })}
        onInc={() => patchStyle({ opacity: clamp(r2(style.opacity + 0.05), [0, 1]) })}
      />
      <Findable label={t("clouds3d.structure")}>
        <CloudMaskEditor
          mask={style.mask}
          color={style.color}
          onChange={(mask) => patchStyle({ mask })}
        />
      </Findable>
      <div className="flex flex-wrap gap-2 py-2">
        <button
          type="button"
          className={btn}
          onClick={() => {
            const { standalone, ...look } = DEFAULT_CLOUD_STYLE;
            void standalone;
            patchStyle(look);
          }}
        >
          {t("clouds3d.resetLook")}
        </button>
        {ownLayer && (
          <button type="button" onClick={remove} className={btn}>
            {t("clouds3d.removeLayer")}
          </button>
        )}
      </div>
    </>
  );
}
