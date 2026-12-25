import { useTranslation } from "react-i18next";
import { Findable } from "@/components/settingsNav";
import { SettingRow } from "@/components/SettingRow";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import {
  CAM_VIEW_MODES,
  CAM_VIEW_SIDES,
  MAX_CAM_VIEW_WINDOWS,
  mainCamViewSpec,
  newCamViewWindow,
  wrapAngle,
  type CameraViewsSettings,
  type CamViewSpec,
  type CamViewWindow,
} from "./settings";
import { zoomOutAgain } from "./zoomTrigger";

// KAMERAVYER dials, under KAMERA: the main screen's view (first person, or
// round the bather from a side, a fixed spot that tracks them, a zoom-out
// that freezes, or a soft chase camera that follows them), the
// aperture (depth of field) and the extra view windows.

const btn =
  "rounded-full border ui-line-2 ui-surface px-3 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink transition active:scale-95 disabled:opacity-40";

function Heading({ children }: { children: string }) {
  return (
    <div className="mt-2 mb-1 text-center text-[9px] font-light tracking-[0.28em] ui-ink-faint">
      {children}
    </div>
  );
}

/** The side whose angle matches, if any. */
function sideIndex(angle: number) {
  return CAM_VIEW_SIDES.findIndex((s) => Math.abs(wrapAngle(angle) - s.angle) < 0.5);
}

/** Rows for one view's spec (the main screen's or a window's). */
function ViewSpecRows({
  spec,
  set,
  zoomKey,
}: {
  spec: CamViewSpec;
  set: (patch: Partial<CamViewSpec>) => void;
  zoomKey: string;
}) {
  const { t } = useTranslation();
  const modeIdx = Math.max(0, CAM_VIEW_MODES.indexOf(spec.mode));
  const modeLabels = CAM_VIEW_MODES.map((m) => t(`cameraViews.mode.${m}`));
  const sideLabels = CAM_VIEW_SIDES.map((s) => t(`cameraViews.side.${s.id}`));
  const side = sideIndex(spec.angle);
  const n = CAM_VIEW_MODES.length;
  const cycleSide = (dir: number) => {
    const from = side >= 0 ? side : Math.round(wrapAngle(spec.angle) / 90) % 4;
    set({ angle: CAM_VIEW_SIDES[(from + dir + 4) % 4].angle });
  };
  return (
    <>
      <SettingRow
        label={t("cameraViews.view")}
        value={modeLabels[modeIdx]}
        onDec={() => set({ mode: CAM_VIEW_MODES[(modeIdx + n - 1) % n] })}
        onInc={() => set({ mode: CAM_VIEW_MODES[(modeIdx + 1) % n] })}
        options={modeLabels}
        selectedIndex={modeIdx}
        onSelectIndex={(i) => set({ mode: CAM_VIEW_MODES[i] })}
      />
      {spec.mode !== "eye" && (
        <>
          <SettingRow
            label={t("cameraViews.side.label")}
            value={side >= 0 ? sideLabels[side] : `${Math.round(spec.angle)}°`}
            onDec={() => cycleSide(-1)}
            onInc={() => cycleSide(1)}
            options={sideLabels}
            selectedIndex={side >= 0 ? side : undefined}
            onSelectIndex={(i) => set({ angle: CAM_VIEW_SIDES[i].angle })}
          />
          <SettingRow
            label={t("cameraViews.angle")}
            mode="number"
            value={`${Math.round(spec.angle)}°`}
            rawValue={spec.angle}
            onSet={(x) => set({ angle: wrapAngle(x) })}
            min={0}
            max={359}
            step={5}
            onDec={() => set({ angle: wrapAngle(spec.angle - 5) })}
            onInc={() => set({ angle: wrapAngle(spec.angle + 5) })}
          />
          <SettingRow
            label={t("cameraViews.distance")}
            mode="number"
            value={`${spec.distance.toFixed(1)} m`}
            rawValue={spec.distance}
            onSet={(x) => set({ distance: Math.max(0, x) })}
            min={0.5}
            max={20}
            step={0.1}
            onDec={() => set({ distance: Math.max(0.3, +(spec.distance - 0.25).toFixed(2)) })}
            onInc={() => set({ distance: +(spec.distance + 0.25).toFixed(2) })}
          />
          <SettingRow
            label={t("cameraViews.height")}
            mode="number"
            value={`${spec.height >= 0 ? "+" : ""}${spec.height.toFixed(1)} m`}
            rawValue={spec.height}
            onSet={(x) => set({ height: x })}
            min={-5}
            max={10}
            step={0.1}
            onDec={() => set({ height: +(spec.height - 0.1).toFixed(2) })}
            onInc={() => set({ height: +(spec.height + 0.1).toFixed(2) })}
          />
        </>
      )}
      {spec.mode === "fixedTrack" && (
        <div className="flex justify-center py-1">
          <button type="button" className={btn} onClick={() => zoomOutAgain(zoomKey)}>
            {t("cameraViews.placeAgain")}
          </button>
        </div>
      )}
      {spec.mode === "follow" && (
        <>
          <SettingRow
            label={t("cameraViews.followLag")}
            mode="number"
            value={`${spec.followLag.toFixed(2)} s`}
            rawValue={spec.followLag}
            onSet={(x) => set({ followLag: Math.max(0, x) })}
            min={0}
            max={5}
            step={0.05}
            onDec={() => set({ followLag: Math.max(0, +(spec.followLag - 0.1).toFixed(2)) })}
            onInc={() => set({ followLag: +(spec.followLag + 0.1).toFixed(2) })}
          />
          <SettingRow
            label={t("cameraViews.followTurnLag")}
            mode="number"
            value={`${spec.followTurnLag.toFixed(2)} s`}
            rawValue={spec.followTurnLag}
            onSet={(x) => set({ followTurnLag: Math.max(0, x) })}
            min={0}
            max={5}
            step={0.05}
            onDec={() =>
              set({ followTurnLag: Math.max(0, +(spec.followTurnLag - 0.1).toFixed(2)) })
            }
            onInc={() => set({ followTurnLag: +(spec.followTurnLag + 0.1).toFixed(2) })}
          />
          <SettingRow
            label={t("cameraViews.followAimLag")}
            mode="number"
            value={`${spec.followAimLag.toFixed(2)} s`}
            rawValue={spec.followAimLag}
            onSet={(x) => set({ followAimLag: Math.max(0, x) })}
            min={0}
            max={2}
            step={0.05}
            onDec={() => set({ followAimLag: Math.max(0, +(spec.followAimLag - 0.05).toFixed(2)) })}
            onInc={() => set({ followAimLag: +(spec.followAimLag + 0.05).toFixed(2) })}
          />
          <SettingRow
            label={t("cameraViews.followLookAhead")}
            mode="number"
            value={`${spec.followLookAhead.toFixed(2)} s`}
            rawValue={spec.followLookAhead}
            onSet={(x) => set({ followLookAhead: x })}
            min={0}
            max={3}
            step={0.05}
            onDec={() => set({ followLookAhead: +(spec.followLookAhead - 0.1).toFixed(2) })}
            onInc={() => set({ followLookAhead: +(spec.followLookAhead + 0.1).toFixed(2) })}
          />
        </>
      )}
      {spec.mode === "zoomFreeze" && (
        <>
          <SettingRow
            label={t("cameraViews.zoom")}
            mode="number"
            value={`${spec.zoom.toFixed(0)} m`}
            rawValue={spec.zoom}
            onSet={(x) => set({ zoom: Math.max(0, x) })}
            min={0}
            max={200}
            step={1}
            onDec={() => set({ zoom: Math.max(0, Math.round(spec.zoom - 5)) })}
            onInc={() => set({ zoom: Math.round(spec.zoom + 5) })}
          />
          <SettingRow
            label={t("cameraViews.zoomTime")}
            mode="number"
            value={`${spec.zoomTime.toFixed(1)} s`}
            rawValue={spec.zoomTime}
            onSet={(x) => set({ zoomTime: Math.max(0, x) })}
            min={0}
            max={10}
            step={0.1}
            onDec={() => set({ zoomTime: Math.max(0, +(spec.zoomTime - 0.5).toFixed(1)) })}
            onInc={() => set({ zoomTime: +(spec.zoomTime + 0.5).toFixed(1) })}
          />
          <div className="flex justify-center py-1">
            <button type="button" className={btn} onClick={() => zoomOutAgain(zoomKey)}>
              {t("cameraViews.zoomAgain")}
            </button>
          </div>
        </>
      )}
    </>
  );
}

export function CameraViewsPanel({
  cameraViews,
}: {
  cameraViews: AppSettingsHandle<CameraViewsSettings>;
}) {
  const { t } = useTranslation();
  const v = cameraViews.values;
  const s = cameraViews.setters;
  const setMain = (p: Partial<CamViewSpec>) => {
    if (p.mode !== undefined) s.camViewMode(p.mode);
    if (p.angle !== undefined) s.camViewAngle(p.angle);
    if (p.distance !== undefined) s.camViewDistance(p.distance);
    if (p.height !== undefined) s.camViewHeight(p.height);
    if (p.zoom !== undefined) s.camViewZoom(p.zoom);
    if (p.zoomTime !== undefined) s.camViewZoomTime(p.zoomTime);
    if (p.followLag !== undefined) s.camViewFollowLag(p.followLag);
    if (p.followTurnLag !== undefined) s.camViewFollowTurnLag(p.followTurnLag);
    if (p.followAimLag !== undefined) s.camViewFollowAimLag(p.followAimLag);
    if (p.followLookAhead !== undefined) s.camViewFollowLookAhead(p.followLookAhead);
  };
  const patchWindow = (id: number, p: Partial<CamViewWindow>) =>
    s.camViewWindows((prev) => prev.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const addWindow = () =>
    s.camViewWindows((prev) =>
      prev.length >= MAX_CAM_VIEW_WINDOWS ? prev : [...prev, newCamViewWindow(prev)],
    );

  return (
    <>
      <Findable label={t("cameraViews.title")}>
        <div className="pt-4 pb-1 text-[10px] font-light tracking-[0.28em] ui-ink-muted">
          {t("cameraViews.title")}
        </div>
      </Findable>
      <p className="ui-ink-muted py-1 text-xs font-light leading-snug">{t("cameraViews.hint")}</p>
      <ViewSpecRows spec={mainCamViewSpec(v)} set={setMain} zoomKey="main" />

      <Heading>{t("cameraViews.lensHeading")}</Heading>
      <SettingRow
        label={t("cameraViews.aperture")}
        mode="number"
        value={v.camViewAperture > 0 ? `f/${v.camViewAperture.toFixed(1)}` : t("common.off")}
        rawValue={v.camViewAperture}
        onSet={(x) => s.camViewAperture(Math.max(0, x))}
        min={0}
        max={22}
        step={0.1}
        onDec={() =>
          s.camViewAperture((x) => (x <= 1 ? 0 : Math.max(1, +(x / Math.SQRT2).toFixed(1))))
        }
        onInc={() => s.camViewAperture((x) => (x <= 0 ? 1.4 : +(x * Math.SQRT2).toFixed(1)))}
      />
      {v.camViewAperture > 0 && (
        <>
          <SettingRow
            label={t("cameraViews.focus")}
            mode="number"
            value={
              v.camViewFocus > 0 ? `${v.camViewFocus.toFixed(1)} m` : t("cameraViews.focusAuto")
            }
            rawValue={v.camViewFocus}
            onSet={(x) => s.camViewFocus(Math.max(0, x))}
            min={0}
            max={100}
            step={0.5}
            onDec={() => s.camViewFocus((x) => Math.max(0, +(x - 0.5).toFixed(1)))}
            onInc={() => s.camViewFocus((x) => +(x + 0.5).toFixed(1))}
          />
          <SettingRow
            label={t("cameraViews.maxBlur")}
            mode="number"
            value={`${v.camViewMaxBlur.toFixed(1)}%`}
            rawValue={v.camViewMaxBlur}
            onSet={(x) => s.camViewMaxBlur(Math.max(0, x))}
            min={0}
            max={5}
            step={0.1}
            onDec={() => s.camViewMaxBlur((x) => Math.max(0, +(x - 0.25).toFixed(2)))}
            onInc={() => s.camViewMaxBlur((x) => +(x + 0.25).toFixed(2))}
          />
        </>
      )}

      <Heading>{t("cameraViews.windowsHeading")}</Heading>
      <Findable label={t("cameraViews.addWindow")}>
        <div className="flex flex-wrap justify-center gap-2 py-1">
          <button
            type="button"
            className={btn}
            onClick={addWindow}
            disabled={v.camViewWindows.length >= MAX_CAM_VIEW_WINDOWS}
          >
            {t("cameraViews.addWindow")}
          </button>
        </div>
      </Findable>
      {v.camViewWindows.length > 0 && (
        <>
          <p className="ui-ink-muted py-1 text-xs font-light leading-snug">
            {t("cameraViews.windowsHint")}
          </p>
          <SettingRow
            label={t("cameraViews.windowFps")}
            mode="number"
            value={
              v.camViewWindowFps > 0
                ? `${Math.round(v.camViewWindowFps)}`
                : t("cameraViews.everyFrame")
            }
            rawValue={v.camViewWindowFps}
            onSet={(x) => s.camViewWindowFps(Math.max(0, x))}
            min={0}
            max={60}
            step={1}
            onDec={() => s.camViewWindowFps((x) => Math.max(0, Math.round(x - 5)))}
            onInc={() => s.camViewWindowFps((x) => Math.round(x + 5))}
          />
          <SettingRow
            label={t("cameraViews.windowRes")}
            mode="number"
            value={`${Math.round(v.camViewWindowRes * 100)}%`}
            rawValue={v.camViewWindowRes}
            onSet={(x) => s.camViewWindowRes(Math.max(0.25, Math.min(1, x)))}
            min={0.25}
            max={1}
            step={0.05}
            onDec={() => s.camViewWindowRes((x) => Math.max(0.25, +(x - 0.05).toFixed(2)))}
            onInc={() => s.camViewWindowRes((x) => Math.min(1, +(x + 0.05).toFixed(2)))}
          />
          {v.camViewWindows.map((w, i) => (
            <div key={w.id}>
              <Heading>{t("cameraViews.windowN", { n: i + 1 })}</Heading>
              <ViewSpecRows spec={w} set={(p) => patchWindow(w.id, p)} zoomKey={`window:${w.id}`} />
              <SettingRow
                label={t("cameraViews.fov")}
                mode="number"
                value={`${Math.round(w.fov)}°`}
                rawValue={w.fov}
                onSet={(x) => patchWindow(w.id, { fov: Math.max(5, Math.min(170, x)) })}
                min={20}
                max={120}
                step={1}
                onDec={() => patchWindow(w.id, { fov: Math.max(5, w.fov - 5) })}
                onInc={() => patchWindow(w.id, { fov: Math.min(170, w.fov + 5) })}
              />
              <div className="flex justify-center py-1">
                <button
                  type="button"
                  className={btn}
                  onClick={() => s.camViewWindows((prev) => prev.filter((x) => x.id !== w.id))}
                >
                  {t("cameraViews.removeWindow")}
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
