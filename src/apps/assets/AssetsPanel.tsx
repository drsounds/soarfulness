import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AssetsControls } from "./useAssets";

// ASSETS' on/off row, next to the scene picker its levels show up in.
export function AssetsPanel({ assets }: { assets: AssetsControls }) {
  const { t } = useTranslation();
  if (!assets.available) return null;
  return (
    <SettingRow
      label={t("dial.env.assetsApp")}
      value={assets.on ? t("common.on") : t("common.off")}
      onDec={() => assets.toggle(false)}
      onInc={() => assets.toggle(true)}
    />
  );
}
