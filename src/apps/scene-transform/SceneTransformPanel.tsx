import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import {
  clearOverride,
  hasOverride,
  putOverride,
  resolveSceneTransform,
  setOverrideAxis,
  type ManifestTransform,
  type SceneTransformOverride,
  type SceneTransformPart,
} from "./sceneTransform";
import type { SceneTransformSettings } from "./settings";

// SCENPLACERING dials, under PLATS right after the scene picker: position,
// rotation and scale of the current scene, saved per scene. Each row starts
// at the scene manifest's own value; changing it stores an override for that
// scene only. Typed numbers are stored as-is (min/max are the slider's range).

const AXES = ["X", "Y", "Z"] as const;

const fmt = (v: number, digits: number) => {
  const s = v.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
};

type RowSpec = {
  part: SceneTransformPart;
  unit: string;
  min: number;
  max: number;
  step: number;
  digits: number;
};

const ROWS: RowSpec[] = [
  { part: "position", unit: "m", min: -2000, max: 2000, step: 1, digits: 2 },
  { part: "rotation", unit: "°", min: -180, max: 180, step: 5, digits: 1 },
  { part: "scale", unit: "×", min: 0.01, max: 20, step: 0.1, digits: 3 },
];

export function SceneTransformPanel({
  sceneTransform,
  sceneId,
  sceneName,
  base,
}: {
  sceneTransform: AppSettingsHandle<SceneTransformSettings>;
  sceneId: string | null;
  sceneName: string;
  /** The current scene's manifest transform (null until it has loaded). */
  base: ManifestTransform | null;
}) {
  const { t } = useTranslation();
  if (!sceneId) return null;
  const all = sceneTransform.values.sceneTransformOverrides;
  const override: SceneTransformOverride | undefined = all[sceneId];
  const cur = resolveSceneTransform(base, override);
  const set = (fn: (o: SceneTransformOverride | undefined) => SceneTransformOverride) =>
    sceneTransform.setters.sceneTransformOverrides((m) => putOverride(m, sceneId, fn(m[sceneId])));
  const axisTo = (part: SceneTransformPart, axis: 0 | 1 | 2, v: number) =>
    set((o) => setOverrideAxis(resolveSceneTransform(base, o), o, part, axis, v));
  const scaleAll = (v: number) => Number.isFinite(v) && set((o) => ({ ...o, scale: [v, v, v] }));
  const uniform = cur.scale[0] === cur.scale[1] && cur.scale[1] === cur.scale[2];
  const btn =
    "rounded-full border ui-line-1 ui-tint-1 px-2.5 py-0.5 text-[9px] font-light tracking-wider ui-ink-muted transition active:scale-95 ui-press disabled:opacity-30";

  return (
    <>
      <Findable label={t("sceneTransform.title")}>
        <div className="flex w-full flex-wrap items-center justify-center gap-1.5 pt-3 pb-1">
          <span className="text-[9px] font-light tracking-[0.28em] ui-ink-faint">
            {t("sceneTransform.title")}
          </span>
          <button
            onClick={() => set(() => clearOverride(undefined))}
            disabled={!hasOverride(override)}
            className={btn}
          >
            {t("sceneTransform.reset")}
          </button>
        </div>
        <p className="ui-ink-muted pb-1 text-center text-xs font-light leading-snug">
          {hasOverride(override)
            ? t("sceneTransform.overridden", { scene: sceneName })
            : t("sceneTransform.fromManifest", { scene: sceneName })}
        </p>
      </Findable>
      {ROWS.map((r) => (
        <div key={r.part}>
          {r.part === "scale" && (
            <SettingRow
              label={t("sceneTransform.scaleUniform")}
              mode="number"
              value={
                uniform ? `${fmt(cur.scale[0], r.digits)}${r.unit}` : t("sceneTransform.mixed")
              }
              rawValue={cur.scale[0]}
              onSet={scaleAll}
              min={r.min}
              max={r.max}
              step={r.step}
              onDec={() => scaleAll(Math.max(r.min, +(cur.scale[0] - r.step).toFixed(3)))}
              onInc={() => scaleAll(+(cur.scale[0] + r.step).toFixed(3))}
            />
          )}
          {AXES.map((ax, i) => {
            const axis = i as 0 | 1 | 2;
            const v = cur[r.part][axis];
            const floor = r.part === "scale" ? r.min : -Infinity;
            return (
              <SettingRow
                key={ax}
                label={`${t(`sceneTransform.${r.part}`)} ${ax}`}
                mode="number"
                value={`${fmt(v, r.digits)}${r.unit}`}
                rawValue={v}
                onSet={(x) => axisTo(r.part, axis, x)}
                min={r.min}
                max={r.max}
                step={r.step}
                onDec={() => axisTo(r.part, axis, Math.max(floor, +(v - r.step).toFixed(3)))}
                onInc={() => axisTo(r.part, axis, +(v + r.step).toFixed(3))}
              />
            );
          })}
          {override?.[r.part] && (
            <div className="flex justify-center pb-1">
              <button onClick={() => set((o) => clearOverride(o, r.part))} className={btn}>
                {t(`sceneTransform.reset_${r.part}`)}
              </button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
