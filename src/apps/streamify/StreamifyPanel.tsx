import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import type { StreamifySettings } from "./settings";

// STRÖMMAR dials. Reads and writes the app's settings handle
// (`useAppSettings(STREAMIFY_DEFAULTS, ...)` in routes/index.tsx). The
// whirlpool's own speed, radius and direction are the TORNADO dials: entering
// a scene whirlpool switches that mode on.

export function StreamifyPanel({ streamify }: { streamify: AppSettingsHandle<StreamifySettings> }) {
  const { t } = useTranslation();
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const {
    streamifyOn,
    streamifySpeed,
    streamifyWhirlpoolPull,
    streamifyWhirlpoolReach,
    streamifySideFade,
    streamifyEndFade,
    streamifyFaceFlow,
    streamifyShowMarkers,
  } = streamify.values;
  const set = streamify.setters;
  return (
    <>
      <SettingRow
        label={t("dial.streamify.on")}
        value={onOff(streamifyOn)}
        onDec={() => set.streamifyOn(false)}
        onInc={() => set.streamifyOn(true)}
      />
      {streamifyOn && (
        <>
          <SettingRow
            label={t("dial.streamify.speed")}
            mode="number"
            value={`${streamifySpeed.toFixed(1)} m/s`}
            rawValue={streamifySpeed}
            onSet={(v) => set.streamifySpeed(v)}
            min={0}
            max={40}
            step={0.5}
            onDec={() => set.streamifySpeed((v) => Math.max(0, +(v - 0.5).toFixed(1)))}
            onInc={() => set.streamifySpeed((v) => Math.min(40, +(v + 0.5).toFixed(1)))}
          />
          <SettingRow
            label={t("dial.streamify.whirlpoolPull")}
            mode="number"
            value={`${Math.round(streamifyWhirlpoolPull * 100)}%`}
            rawValue={streamifyWhirlpoolPull}
            onSet={(v) => set.streamifyWhirlpoolPull(v)}
            min={0}
            max={3}
            step={0.05}
            onDec={() => set.streamifyWhirlpoolPull((v) => Math.max(0, +(v - 0.05).toFixed(2)))}
            onInc={() => set.streamifyWhirlpoolPull((v) => Math.min(3, +(v + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.streamify.whirlpoolReach")}
            mode="number"
            value={`${streamifyWhirlpoolReach.toFixed(1)}×`}
            rawValue={streamifyWhirlpoolReach}
            onSet={(v) => set.streamifyWhirlpoolReach(v)}
            min={1}
            max={10}
            step={0.5}
            onDec={() => set.streamifyWhirlpoolReach((v) => Math.max(1, +(v - 0.5).toFixed(1)))}
            onInc={() => set.streamifyWhirlpoolReach((v) => Math.min(10, +(v + 0.5).toFixed(1)))}
          />
          <SettingRow
            label={t("dial.streamify.sideFade")}
            mode="number"
            value={`${Math.round(streamifySideFade * 100)}%`}
            rawValue={streamifySideFade}
            onSet={(v) => set.streamifySideFade(v)}
            min={0}
            max={1}
            step={0.05}
            onDec={() => set.streamifySideFade((v) => Math.max(0, +(v - 0.05).toFixed(2)))}
            onInc={() => set.streamifySideFade((v) => Math.min(1, +(v + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.streamify.endFade")}
            mode="number"
            value={`${Math.round(streamifyEndFade * 100)}%`}
            rawValue={streamifyEndFade}
            onSet={(v) => set.streamifyEndFade(v)}
            min={0}
            max={2}
            step={0.05}
            onDec={() => set.streamifyEndFade((v) => Math.max(0, +(v - 0.05).toFixed(2)))}
            onInc={() => set.streamifyEndFade((v) => Math.min(2, +(v + 0.05).toFixed(2)))}
          />
          <SettingRow
            label={t("dial.streamify.faceFlow")}
            value={onOff(streamifyFaceFlow)}
            onDec={() => set.streamifyFaceFlow(false)}
            onInc={() => set.streamifyFaceFlow(true)}
          />
          <SettingRow
            label={t("dial.streamify.showMarkers")}
            value={onOff(streamifyShowMarkers)}
            onDec={() => set.streamifyShowMarkers(false)}
            onInc={() => set.streamifyShowMarkers(true)}
          />
        </>
      )}
    </>
  );
}
