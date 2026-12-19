import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import type { Backdrop3dSettings } from "./settings";

// 3D-BAKGRUND dials, under TID with the other skybox settings: on/off, how
// far away the objects stand and how much they move with you, their depth,
// what counts as an object, and the two seam fades.

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** One dial step from `x`, snapped to the step and kept within [lo, hi]. */
const step = (x: number, by: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, +(Math.round((x + by) / Math.abs(by)) * Math.abs(by)).toFixed(3)));

export function Backdrop3dPanel({
  backdrop3d,
}: {
  backdrop3d: AppSettingsHandle<Backdrop3dSettings>;
}) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const v = backdrop3d.values;
  const s = backdrop3d.setters;

  return (
    <>
      <Findable label={t("backdrop3d.title")}>
        <div className="pt-4 pb-1 text-[10px] font-light tracking-[0.28em] ui-ink-muted">
          {t("backdrop3d.title")}
        </div>
      </Findable>
      <SettingRow
        label={t("backdrop3d.on")}
        value={onOff(v.backdrop3dOn)}
        onDec={() => s.backdrop3dOn(false)}
        onInc={() => s.backdrop3dOn(true)}
      />
      {v.backdrop3dOn && (
        <>
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t("backdrop3d.hint")}
          </p>
          <SettingRow
            label={t("backdrop3d.distance")}
            mode="number"
            value={`${v.backdrop3dDistance} m`}
            rawValue={v.backdrop3dDistance}
            onSet={(v) => s.backdrop3dDistance(Math.max(100, v))}
            min={100}
            max={2000}
            step={25}
            onDec={() => s.backdrop3dDistance((x) => step(x, -25, 100, 2000))}
            onInc={() => s.backdrop3dDistance((x) => step(x, 25, 100, 2000))}
          />
          <SettingRow
            label={t("backdrop3d.parallax")}
            mode="number"
            value={pct(v.backdrop3dParallax)}
            rawValue={v.backdrop3dParallax}
            onSet={(v) => s.backdrop3dParallax(Math.max(0, v))}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.backdrop3dParallax((x) => step(x, -0.05, 0, 1))}
            onInc={() => s.backdrop3dParallax((x) => step(x, 0.05, 0, 1))}
          />
          <SettingRow
            label={t("backdrop3d.depth")}
            mode="number"
            value={pct(v.backdrop3dDepth)}
            rawValue={v.backdrop3dDepth}
            onSet={(v) => s.backdrop3dDepth(Math.max(0, v))}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.backdrop3dDepth((x) => step(x, -0.05, 0, 1))}
            onInc={() => s.backdrop3dDepth((x) => step(x, 0.05, 0, 1))}
          />
          <SettingRow
            label={t("backdrop3d.depthVariation")}
            mode="number"
            value={pct(v.backdrop3dDepthVariation)}
            rawValue={v.backdrop3dDepthVariation}
            onSet={(v) => s.backdrop3dDepthVariation(Math.max(0, v))}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.backdrop3dDepthVariation((x) => step(x, -0.05, 0, 1))}
            onInc={() => s.backdrop3dDepthVariation((x) => step(x, 0.05, 0, 1))}
          />
          <SettingRow
            label={t("backdrop3d.minHeight")}
            mode="number"
            value={`${v.backdrop3dMinHeight}°`}
            rawValue={v.backdrop3dMinHeight}
            onSet={(v) => s.backdrop3dMinHeight(Math.max(0.2, v))}
            min={0.2}
            max={10}
            step={0.2}
            onDec={() => s.backdrop3dMinHeight((x) => step(x, -0.2, 0.2, 10))}
            onInc={() => s.backdrop3dMinHeight((x) => step(x, 0.2, 0.2, 10))}
          />
          <SettingRow
            label={t("backdrop3d.edgeFade")}
            mode="number"
            value={`${v.backdrop3dEdgeFade}°`}
            rawValue={v.backdrop3dEdgeFade}
            onSet={(v) => s.backdrop3dEdgeFade(Math.max(0, v))}
            min={0}
            max={15}
            step={0.5}
            onDec={() => s.backdrop3dEdgeFade((x) => step(x, -0.5, 0, 15))}
            onInc={() => s.backdrop3dEdgeFade((x) => step(x, 0.5, 0, 15))}
          />
          <SettingRow
            label={t("backdrop3d.sideFade")}
            mode="number"
            value={pct(v.backdrop3dSideFade)}
            rawValue={v.backdrop3dSideFade}
            onSet={(v) => s.backdrop3dSideFade(Math.max(0, v))}
            min={0}
            max={1}
            step={0.05}
            onDec={() => s.backdrop3dSideFade((x) => step(x, -0.05, 0, 1))}
            onInc={() => s.backdrop3dSideFade((x) => step(x, 0.05, 0, 1))}
          />
          <SettingRow
            label={t("backdrop3d.debug")}
            value={onOff(v.backdrop3dDebug)}
            onDec={() => s.backdrop3dDebug(false)}
            onInc={() => s.backdrop3dDebug(true)}
          />
        </>
      )}
    </>
  );
}
