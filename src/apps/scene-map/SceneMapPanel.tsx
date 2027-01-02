import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import {
  miniRange,
  pickOption,
  SCENE_MAP_BUTTON_SPOTS,
  SCENE_MAP_HEIGHTS,
  SCENE_MAP_MINI_RANGE_MAX,
  SCENE_MAP_MINI_RANGE_MIN,
  SCENE_MAP_MINI_SHAPES,
  SCENE_MAP_MINI_SIZES,
  type SceneMapSettings,
} from "./settings";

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
  const cycle = <T extends string>(list: readonly T[], cur: T, dir: number) =>
    list[(Math.max(0, list.indexOf(cur)) + dir + list.length) % list.length];
  const listRow = <T extends string>(
    label: string,
    list: readonly T[],
    cur: T,
    text: (o: T) => string,
    set: (o: T) => void,
  ) => (
    <SettingRow
      label={label}
      value={text(cur)}
      options={list.map(text)}
      selectedIndex={Math.max(0, list.indexOf(cur))}
      onSelectIndex={(i) => set(list[i] ?? list[0])}
      onDec={() => set(cycle(list, cur, -1))}
      onInc={() => set(cycle(list, cur, 1))}
    />
  );
  const onOff = (on: boolean) => t(on ? "common.on" : "common.off");
  const spot = pickOption(SCENE_MAP_BUTTON_SPOTS, v.sceneMapButtonSpot, "topbar");
  const size = pickOption(SCENE_MAP_MINI_SIZES, v.sceneMapMiniSize, "medium");
  const shape = pickOption(SCENE_MAP_MINI_SHAPES, v.sceneMapMiniShape, "round");
  const height = pickOption(SCENE_MAP_HEIGHTS, v.sceneMapHeight, "keep");
  const range = miniRange(v.sceneMapMiniRange);
  const rangeStep = range < 100 ? 5 : range < 300 ? 10 : 50;
  return (
    <>
      <SettingRow
        label={t("dial.env.sceneMap")}
        value={onOff(v.sceneMapOn)}
        onDec={() => s.sceneMapOn(false)}
        onInc={() => s.sceneMapOn(true)}
      />
      {v.sceneMapOn &&
        listRow(
          t("dial.env.sceneMapButtonSpot"),
          SCENE_MAP_BUTTON_SPOTS,
          spot,
          (o) => t(`sceneMap.spot.${o}`),
          s.sceneMapButtonSpot,
        )}
      <SettingRow
        label={t("dial.env.sceneMapMini")}
        value={onOff(v.sceneMapMini)}
        onDec={() => s.sceneMapMini(false)}
        onInc={() => s.sceneMapMini(true)}
      />
      {v.sceneMapMini && (
        <>
          {listRow(
            t("dial.env.sceneMapMiniSize"),
            SCENE_MAP_MINI_SIZES,
            size,
            (o) => t(`sceneMap.size.${o}`),
            s.sceneMapMiniSize,
          )}
          <SettingRow
            label={t("dial.env.sceneMapMiniRange")}
            mode="number"
            value={`${Math.round(range)} m`}
            rawValue={range}
            onSet={(x) => s.sceneMapMiniRange(miniRange(x))}
            min={SCENE_MAP_MINI_RANGE_MIN}
            max={SCENE_MAP_MINI_RANGE_MAX}
            step={5}
            onDec={() => s.sceneMapMiniRange(miniRange(range - rangeStep))}
            onInc={() => s.sceneMapMiniRange(miniRange(range + rangeStep))}
          />
          <SettingRow
            label={t("dial.env.sceneMapMiniHeadingUp")}
            value={t(v.sceneMapMiniHeadingUp ? "sceneMap.turn.heading" : "sceneMap.turn.north")}
            options={[t("sceneMap.turn.north"), t("sceneMap.turn.heading")]}
            selectedIndex={v.sceneMapMiniHeadingUp ? 1 : 0}
            onSelectIndex={(i) => s.sceneMapMiniHeadingUp(i === 1)}
            onDec={() => s.sceneMapMiniHeadingUp(false)}
            onInc={() => s.sceneMapMiniHeadingUp(true)}
          />
          {listRow(
            t("dial.env.sceneMapMiniShape"),
            SCENE_MAP_MINI_SHAPES,
            shape,
            (o) => t(`sceneMap.shape.${o}`),
            s.sceneMapMiniShape,
          )}
        </>
      )}
      {(v.sceneMapOn || v.sceneMapMini) && (
        <>
          {listRow(
            t("dial.env.sceneMapHeight"),
            SCENE_MAP_HEIGHTS,
            height,
            (o) => t(`sceneMap.height.${o}`),
            s.sceneMapHeight,
          )}
          <SettingRow
            label={t("dial.env.sceneMapConfirm")}
            value={onOff(v.sceneMapConfirm)}
            onDec={() => s.sceneMapConfirm(false)}
            onInc={() => s.sceneMapConfirm(true)}
          />
        </>
      )}
      <div className="flex justify-center pb-1">
        <button
          onClick={onOpen}
          className="rounded-full border ui-line-1 ui-tint-1 px-2.5 py-0.5 text-[9px] font-light tracking-wider ui-ink-muted transition active:scale-95 ui-press"
        >
          {t("sceneMap.open")}
        </button>
      </div>
    </>
  );
}
