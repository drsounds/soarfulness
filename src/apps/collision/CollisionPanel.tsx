import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import type { CollisionSettings } from "./settings";

export function CollisionPanel({ collision }: { collision: AppSettingsHandle<CollisionSettings> }) {
  const { t } = useTranslation();
  const onOff = (on: boolean) => t(on ? "common.on" : "common.off");
  return (
    <>
      <SettingRow
        label={t("dial.wave.collision")}
        value={onOff(collision.values.collisionOn)}
        onDec={() => collision.setters.collisionOn(false)}
        onInc={() => collision.setters.collisionOn(true)}
      />
      <SettingRow
        label={t("dial.wave.collisionDebug")}
        value={onOff(collision.values.collisionDebug)}
        onDec={() => collision.setters.collisionDebug(false)}
        onInc={() => collision.setters.collisionDebug(true)}
      />
    </>
  );
}
