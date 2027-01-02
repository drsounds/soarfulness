import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { SCENE_MAP_HEIGHTS, type SceneMapSettings } from "./settings";

// KARTA rows, under PLATS (Place & world) after the spawn location picker.
export function SceneMapPanel({
  sceneMap,
  onOpen,
}: {
  sceneMap: AppSettingsHandle<SceneMapSettings>;
  /** Opens the map right away (closes settings). */
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { values: v, setters: s } = sceneMap;
  const hIdx = SCENE_MAP_HEIGHTS.indexOf(v.sceneMapHeight);
  const cycleHeight = (dir: number) =>
    s.sceneMapHeight(
      SCENE_MAP_HEIGHTS[(hIdx + dir + SCENE_MAP_HEIGHTS.length) % SCENE_MAP_HEIGHTS.length],
    );
  return (
    <>
      <SettingRow
        label={t("dial.env.sceneMap")}
        value={t(v.sceneMapOn ? "common.on" : "common.off")}
        onDec={() => s.sceneMapOn(false)}
        onInc={() => s.sceneMapOn(true)}
      />
      {v.sceneMapOn && (
        <>
          <SettingRow
            label={t("dial.env.sceneMapHeight")}
            value={t(`sceneMap.height.${v.sceneMapHeight}`)}
            options={SCENE_MAP_HEIGHTS.map((h) => t(`sceneMap.height.${h}`))}
            selectedIndex={Math.max(0, hIdx)}
            onSelectIndex={(i) => s.sceneMapHeight(SCENE_MAP_HEIGHTS[i] ?? "keep")}
            onDec={() => cycleHeight(-1)}
            onInc={() => cycleHeight(1)}
          />
          <SettingRow
            label={t("dial.env.sceneMapConfirm")}
            value={t(v.sceneMapConfirm ? "common.on" : "common.off")}
            onDec={() => s.sceneMapConfirm(false)}
            onInc={() => s.sceneMapConfirm(true)}
          />
          <div className="flex justify-center pb-1">
            <button
              onClick={onOpen}
              className="rounded-full border ui-line-1 ui-tint-1 px-2.5 py-0.5 text-[9px] font-light tracking-wider ui-ink-muted transition active:scale-95 ui-press"
            >
              {t("sceneMap.open")}
            </button>
          </div>
        </>
      )}
    </>
  );
}
