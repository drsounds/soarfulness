import { useTranslation } from "react-i18next";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import type { ThereminSettings } from "@/apps/theremin/settings";
import { ThereminBadge } from "@/apps/theremin/ThereminOverlay";
import { useBodyminStatus } from "./bodyminLink";

/** The theremin's status line, saying what the body is seen doing while it plays. */
export function BodyminBadge(props: {
  theremin: AppSettingsHandle<ThereminSettings>;
  audioOn: boolean;
}) {
  const { t } = useTranslation();
  const status = useBodyminStatus();
  return (
    <ThereminBadge {...props} body={status ? t(`dial.bodymin.status.${status}`) : undefined} />
  );
}
