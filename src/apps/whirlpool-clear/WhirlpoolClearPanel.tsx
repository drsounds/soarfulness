import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import type { WhirlpoolClearSettings } from "./settings";

// VIRVELFRIZON rows, shown with the whirlpool's own (TORNADO) rows.
export function WhirlpoolClearPanel({
  whirlpoolClear,
}: {
  whirlpoolClear: AppSettingsHandle<WhirlpoolClearSettings>;
}) {
  const { t } = useTranslation();
  const { values, setters } = whirlpoolClear;
  return (
    <>
      <SettingRow
        label={t("dial.camera.whirlpoolClear")}
        value={t(values.whirlpoolClearOn ? "common.on" : "common.off")}
        onDec={() => setters.whirlpoolClearOn(false)}
        onInc={() => setters.whirlpoolClearOn(true)}
      />
      {values.whirlpoolClearOn && (
        <SettingRow
          label={t("dial.camera.whirlpoolClearMargin")}
          mode="number"
          value={`${values.whirlpoolClearMargin.toFixed(1)}m`}
          rawValue={values.whirlpoolClearMargin}
          onSet={(v) => setters.whirlpoolClearMargin(Math.max(0, v))}
          min={0}
          max={50}
          step={0.5}
          onDec={() => setters.whirlpoolClearMargin((v) => Math.max(0, +(v - 0.5).toFixed(1)))}
          onInc={() => setters.whirlpoolClearMargin((v) => Math.min(50, +(v + 0.5).toFixed(1)))}
        />
      )}
    </>
  );
}
