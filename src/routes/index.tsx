import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createPortal } from "react-dom";
import { formatBuildAge } from "@/lib/buildInfo";
import {
  availableWaterReflection,
  cycleWaterReflection,
  SKYBOX_SURFACE_ID,
} from "@/lib/waterReflection";
import {
  clearStoredViewAspect,
  getViewAspectStyle,
  isViewAspectResetShortcut,
  loadViewAspect,
  loadViewUiMode,
  VIEW_ASPECT_STORAGE_KEY,
  VIEW_UI_MODE_STORAGE_KEY,
  type ViewAspect,
  type ViewUiMode,
} from "@/lib/viewAspect";
import { Capacitor } from "@capacitor/core";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useTranslation } from "react-i18next";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DecorationHudBar } from "@/apps/decorations/DecorationPanel";
import { clothingBuoyancyOffset } from "@/apps/hood/buoyancy";
import {
  CROSS_CROSS_AMP,
  CROSS_MAIN_AMP,
  CROSS_PHASE_OFFSET,
  CrossSeaHeave,
  crossPhaseGap,
  mergeCrossPhasors,
} from "@/lib/crossSeaHeave";
import { useDecorations } from "@/apps/decorations/useDecorations";
import {
  decorationsForLink,
  sanitizeDecorations,
  type DecorationsByScene,
} from "@/apps/decorations/decorations";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { CSS3DTVManager, type DeviceKind } from "@/lib/tv/CSS3DTVManager";
import torusRingsApp from "@/apps/torus-rings/app";
import { TORUS_RINGS_DEFAULTS } from "@/apps/torus-rings/settings";
import type { TorusRingsRuntime } from "@/apps/torus-rings/TorusRingsRuntime";
import { RETRO_PALETTE_INDEX, RETRO_SHADER } from "@/apps/retro/retroShader";
import { ANALOG_TV_SHADER, updateAnalogTvUniforms } from "@/apps/analog-tv/analogTvShader";
import { limitMax, useExtremeLimits, type LimitedControl } from "@/lib/extremeLimits";
import { swayHeaveNorm } from "@/lib/sway";
import neonApp from "@/apps/neon/app";
import { cloneEdgeFilter, sanitizeEdgeFilter, type EdgeFilter } from "@/lib/edgeSelect";
import auroraApp from "@/apps/aurora/app";
import { appFlags, appRegistry } from "@/core/apps/catalog";
import { useAppEnabled } from "@/core/apps/useAppFlags";
import { SWIMMER_DEFAULTS } from "@/apps/swimmer/settings";
import { FLY_DEFAULTS } from "@/apps/fly/settings";
import { BODYFLIGHT_DEFAULTS } from "@/apps/bodyflight/settings";
import { SWING_DEFAULTS } from "@/apps/swing/settings";
import { advanceSwingPhase, mirrorSwingPatch, swingPendulumAngles } from "@/apps/swing/pendulum";
import { TORNADO_DEFAULTS } from "@/apps/tornado/settings";
import {
  dragFinished,
  dragTowardCenter,
  radiusAfterSettingChange,
  clampLiveRadius,
  tornadoFollowYaw,
  tornadoMaxDistance,
} from "@/apps/tornado/TornadoMotion";
import { RIDE_DEFAULTS } from "@/apps/ride/settings";
import { rideSwingAngles } from "@/apps/ride/swing";
import { onAppLifecycle } from "@/core/apps/lifecycle";
import {
  MODE_APP_ID,
  RIDE_APP_ID,
  TORNADO_APP_ID,
  fallbackMode,
  isModeEnabled,
  useEnabledModes,
  useRideAppOn,
  useTornadoAppOn,
} from "@/lib/cameraModeApps";
import { AppHost } from "@/core/apps/host";
import type { FrameContext } from "@/core/apps/types";
import { AURORA_DEFAULTS, type AuroraSettings } from "@/apps/aurora/settings";
import { HOOD_DEFAULTS } from "@/apps/hood/settings";
import { SNOW_DEFAULTS } from "@/apps/snow/settings";
import { useAppSettings } from "@/core/apps/useAppSettings";
import { CONFETTI_DEFAULTS } from "@/apps/confetti/settings";
import { FIREWORKS_DEFAULTS } from "@/apps/fireworks/settings";
import { NEON_DEFAULTS } from "@/apps/neon/settings";
import { RETRO_DEFAULTS } from "@/apps/retro/settings";
import { ANALOG_TV_DEFAULTS } from "@/apps/analog-tv/settings";
import { DAY_NIGHT_DEFAULTS } from "@/apps/day-night/settings";
import { UNDERWATER_FOG_DEFAULTS } from "@/apps/underwater-fog/settings";
import { WAVE_SHAPE_DEFAULTS } from "@/apps/wave-shape/settings";
import { sanitizeWaveShapePoints, WAVE_SHAPE_LUT_SIZE } from "@/apps/wave-shape/waveCurve";
import {
  DEFAULT_WAVE_HEIGHT_CURVE,
  DEFAULT_WAVE_SPEED_CURVE,
  DEFAULT_WAVE_HEIGHT_SLOW_CURVE,
  DEFAULT_WAVE_SPEED_SLOW_CURVE,
  sanitizeMoveCurve,
} from "@/apps/roaming/moveCurve";
import { OPEN_DRIFT_DEFAULTS } from "@/apps/open-drift/settings";
import { STREAMIFY_DEFAULTS } from "@/apps/streamify/settings";
import { AIR_RESISTANCE_DEFAULTS } from "@/apps/air-resistance/settings";
import { sanitizeAirLayers } from "@/apps/air-resistance/airResistance";
import airResistanceApp from "@/apps/air-resistance/app";
import { PLAYER_V2_DEFAULTS, PLAYER_V2_NORMALIZERS } from "@/apps/player-v2/settings";
import playerV2App from "@/apps/player-v2/app";
import cameraViewsApp from "@/apps/camera-views/app";
import { CAMERA_VIEWS_DEFAULTS, CAMERA_VIEWS_NORMALIZERS } from "@/apps/camera-views/settings";
import { ViewWindows } from "@/apps/camera-views/ViewWindows";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import {
  playerV2Active,
  playerV2BeltLift,
  playerV2BuoyancyStep,
  playerV2NaturalBuoyancy,
} from "@/apps/player-v2/hostBridge";
import { BACKDROP_3D_DEFAULTS } from "@/apps/backdrop-3d/settings";
import backdrop3dApp from "@/apps/backdrop-3d/app";
import { ENV_PANO_SHADE_GLSL, ENV_PANO_UNIFORMS_GLSL } from "@/lib/envPanoShade";
import { COLLISION_DEFAULTS } from "@/apps/collision/settings";
import { WHIRLPOOL_CLEAR_DEFAULTS } from "@/apps/whirlpool-clear/settings";
import { SceneMapOverlay, type SceneMapSnapshot } from "@/apps/scene-map/SceneMapOverlay";
import { SceneMiniMap } from "@/apps/scene-map/SceneMiniMap";
import {
  miniRange,
  pickOption,
  SCENE_MAP_BUTTON_SPOTS,
  SCENE_MAP_DEFAULTS,
  SCENE_MAP_MINI_PX,
  SCENE_MAP_MINI_SIZES,
} from "@/apps/scene-map/settings";
import { computeMapFrame } from "@/apps/scene-map/mapFrame";
import { renderTopDown, sceneBoundsXZ, topSurfaceY } from "@/apps/scene-map/topDown";
import { SceneCollision } from "@/apps/collision/SceneCollision";
import { ROAMING_DEFAULTS, sanitizeRoamingWaveSpeedTarget } from "@/apps/roaming/settings";
import { GAMEPAD_DEFAULTS } from "@/apps/gamepad/settings";
import { PIP_DEFAULTS } from "@/apps/pip/settings";
import { BodyminBadge } from "@/apps/bodymin/BodyminBadge";
import { BODYMIN_DEFAULTS } from "@/apps/bodymin/settings";
import { ChordDisplay } from "@/apps/chords/ChordDisplay";
import { CHORDS_DEFAULTS } from "@/apps/chords/settings";
import { HumDisplay } from "@/apps/hum/HumDisplay";
import { HUM_DEFAULTS } from "@/apps/hum/settings";
import { ScreenKeys } from "@/apps/synth/ScreenKeys";
import { SYNTH_DEFAULTS } from "@/apps/synth/settings";
import thereminApp from "@/apps/theremin/app";
import { THEREMIN_DEFAULTS } from "@/apps/theremin/settings";
import { ThereminTouchSurface } from "@/apps/theremin/ThereminOverlay";
import { usePictureInPicture } from "@/apps/pip/usePictureInPicture";
import { cancelSceneFrame, requestSceneFrame, sceneFpsCap } from "@/apps/pip/pipFrames";
import { VOICE_DEFAULTS } from "@/apps/voice/settings";
import { WIND_DEFAULTS, resolveWindTrack, windOff, type WindSettings } from "@/apps/wind/settings";
import { DECORATIONS_DEFAULTS } from "@/apps/decorations/settings";
import { SCENE_TRANSFORM_DEFAULTS } from "@/apps/scene-transform/settings";
import {
  overridesForScene,
  sanitizeSceneTransformOverrides,
  withTransformOverride,
  type ManifestTransform,
} from "@/apps/scene-transform/sceneTransform";
import { altitudeMix, sanitizeWinds, type WindSource } from "@/apps/wind/wind";
import windApp from "@/apps/wind/app";
import { WindHudPanel, type WindControls } from "@/apps/wind/WindPanel";
import underwaterFogApp from "@/apps/underwater-fog/app";
import waveShapeApp from "@/apps/wave-shape/app";
import openDriftApp from "@/apps/open-drift/app";
import streamifyApp from "@/apps/streamify/app";
import type { StreamifyRuntime } from "@/apps/streamify/StreamifyRuntime";
import { easeYawToward } from "@/apps/streamify/StreamField";
import roamingApp from "@/apps/roaming/app";
import { RoamingDebugWindow } from "@/apps/roaming/RoamingDebugWindow";
import type { RoamingPressAction } from "@/apps/roaming/gestures";
import gamepadApp from "@/apps/gamepad/app";
import { GamepadDebugWindow } from "@/apps/gamepad/GamepadDebugWindow";
import type { GamepadAction } from "@/apps/gamepad/bindings";
import { VoiceDebugWindow } from "@/apps/voice/VoiceDebugWindow";
import { VoiceTranscript } from "@/apps/voice/VoiceTranscript";
import { SettingResolver, createVoiceRegistry, type VoiceContext } from "@/apps/voice/commands";
import { LlmInterpreter } from "@/apps/voice/llm/LlmInterpreter";
import { onDeviceLlm } from "@/apps/voice/llm/onDeviceLlm";
import { SETTING_CATALOG } from "@/apps/voice/settingCatalog.generated";
import { Movable } from "@/apps/shortcuts/Movable";
import { createShortcutResolver } from "@/apps/shortcuts/resolver";
import { ShortcutTray } from "@/apps/shortcuts/ShortcutTray";
import { ShortcutsHost, ShortcutsPencilButton } from "@/apps/shortcuts/ShortcutsHost";
import { shortcutsStore, useShortcutsState } from "@/apps/shortcuts/store";
import type { VisibilityContext } from "@/apps/shortcuts/visibility";
import type { SettingsGroupId } from "@/components/settingsNav";
import { buildSettingTargets } from "@/apps/voice/settingTargets";
import { voiceBus } from "@/apps/voice/voiceBus";
import type { VoiceAction } from "@/apps/voice/voiceActions";
import snowApp from "@/apps/snow/app";
import { RAIN_DEFAULTS } from "@/apps/rain/settings";
import { FIREWORKS_LIGHTS } from "@/apps/fireworks/Fireworks";
import fireworksApp from "@/apps/fireworks/app";
import { fireFirework } from "@/apps/fireworks/fireTrigger";
import {
  sanitizeHoodLayers,
  sanitizeHoodLayerDetails,
  type HoodLayer,
  type HoodStyle,
} from "@/apps/hood/hoodLayers";
import { collectSpawnNodes, mergeSpawnLocations } from "@/lib/sceneSpawnNodes";
import { collectIndoorAreas, isInsideIndoorArea } from "@/lib/indoorAreas";
import { applyNeonAccent, applyNeonGlow } from "@/apps/neon/neonAccent";
import { relativeDaylightTint } from "@/apps/day-night/daylightTint";
import { floorLightingAmount } from "@/lib/floorLighting";
import {
  DAY_TIME_ID,
  NIGHT_TIME_ID,
  hasDayNightPair,
  nightBackdropMix,
} from "@/apps/day-night/dayNightBackdrop";
import {
  NEUTRAL_TWILIGHT,
  getSkyLook,
  goldenHourAmount,
  SKY_LOOK_DEFAULTS,
  initSkyLook,
  resetSkyLook,
  sanitizeSkyLook,
  setSkyLook,
  useSkyLook,
  sampleSkyColors,
  sunTintRgb,
  type SkyLook,
} from "@/lib/skyLook";
import { applyNodeVisibility } from "@/lib/gltfVisibility";
import { WatercraftRig } from "@/lib/watercraft/WatercraftRig";
import type { BuildAction, SculptAction, ToolMode } from "@/lib/watercraft/types";
import { WatercraftHud } from "@/components/watercraft/WatercraftHud";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ScenerySelectorButton } from "@/components/ScenerySelectorDialog";
import { VirtualPhone, type RemoteControllerProps } from "@/components/VirtualPhone";
import type { SettingsPanelProps } from "@/components/SettingsPanel";
import { ShareBathDialog } from "@/components/ShareBathDialog";
import { GogglesOverlay } from "@/components/GogglesOverlay";
import { TimeTravelDialog } from "@/components/TimeTravelDialog";
import { TimeTimeline } from "@/apps/day-night/TimeTimeline";
import {
  isFuturisticYear,
  northernHemisphereTimeOfDay,
  seekLocalMinute,
  simulatedDate,
} from "@/lib/timeTravel";
import { PadSlider } from "@/components/PadDial";
import {
  JoystickPad,
  VerticalDial,
  VerticalModeSlider,
  type VerticalMode,
} from "@/components/Joystick";
import { CameraModeIcon, HudIconButton } from "@/components/HudControls";
import {
  FerrisWheel,
  LifeBuoy,
  Map as MapIcon,
  Mountain,
  Rocket,
  Tornado,
  Wind,
} from "lucide-react";
import { hsvToRgb } from "@/lib/waterTint";
import { sanitizeCustomWaterTypes } from "@/lib/waterTypes";
import { lookSpinDeltas } from "@/lib/lookSpin";
import AmbientAudio, { resolveNativeAudioSource } from "@/lib/ambientAudio";
import {
  padToWorldXZ,
  worldXZToPad,
  worldXZBearing,
  bearingToWorldXZ,
  WATER_COLORS,
  BOTTOM_OPTIONS,
  BACKDROPS,
  WATER_SOUNDS,
  SETTINGS_TABS,
  CAMERA_MODES,
  CAMERA_MODE_LABEL_KEYS,
  BODYFLIGHT_AIRFLOW_MAX,
  BODYFLIGHT_GRAVITY_MAX,
  BODYFLIGHT_HOVER_MIN,
  BODYFLIGHT_HOVER_MAX,
  TORNADO_DIRECTION_LABEL_KEYS,
  TORNADO_SEQUENCE_EXIT_MODES,
  TORNADO_SEQUENCE_EXIT_MODE_LABEL_KEYS,
  TORNADO_CAMERA_BEHAVIORS,
  TORNADO_CAMERA_BEHAVIOR_LABEL_KEYS,
  SWING_PRESETS,
  SWING_Y_WAVEFORMS,
  DEPTH_SINE_WAVEFORMS,
  INTERVAL_SESSION_TYPES,
  WAVE_FREQ_MIN,
  WAVE_FREQ_MAX,
  effectiveWaveFreq,
  formatClock,
  PRESET_TAB_FIELDS,
  PRESET_ALL_FIELDS,
  pickFields,
  type CameraMode,
  type SwingPreset,
  type SwingYWaveform,
  type FreakOutAxis,
  FREAK_OUT_AXES,
  type DepthSineWaveform,
  type IntervalSessionType,
  type WavePresetName,
  type TornadoDirection,
  type TornadoSequenceExitMode,
  type TornadoCameraBehavior,
  type SurgeRotationMode,
  type Persisted,
  SKY_CLOUDS_ALTITUDE_MIN,
  SKY_CLOUDS_ALTITUDE_MAX,
  CLOUD_SCALE_MIN,
  CLOUD_SCALE_MAX,
} from "@/lib/settingsShared";
import clouds3dApp from "@/apps/clouds-3d/app";
import { CLOUDS_3D_DEFAULTS } from "@/apps/clouds-3d/settings";
import { sanitizeCloudStyle, sanitizeCustomCloudLayers } from "@/apps/clouds-3d/cloudLayers";
import type { ExtendCloudSlot } from "@/apps/clouds-3d/Clouds3dRuntime";
import skyPuffsApp from "@/apps/sky-puffs/app";
import { SKY_PUFFS_DEFAULTS } from "@/apps/sky-puffs/settings";
import {
  type PresetScope,
  type SavedPreset,
  type RuntimeState,
  type SavedState,
  buildPresetFilePayload,
  extractPresetData,
  downloadJsonFile,
  readJsonFile,
  loadSavedPresets,
  addSavedPreset,
  removeSavedPreset,
  buildStateFilePayload,
  extractStateData,
  isValidRuntimeState,
  loadSavedStates,
  addSavedState,
  removeSavedState,
  buildLibraryFilePayload,
  extractLibraryData,
  mergeById,
  replaceSavedPresets,
  replaceSavedStates,
} from "@/lib/presets";
import { buildAuditTrailFile, type AuditReason } from "@/lib/auditTrail";
import { createAuditTrailStore } from "@/lib/auditTrailStore";
import { onIdle } from "@/lib/idle";
import { isAppUpdateRequired, pickFileFromDevice, saveFileToDevice } from "@/lib/deviceFiles";
import {
  USER_SCENE_APP_ID,
  UserSceneError,
  addUserScene,
  getUserSceneData,
  isUserSceneId,
  listUserScenes,
  removeUserScene,
  userSceneMaxBytes,
  type UserSceneMeta,
} from "@/lib/userScenes";
import { PUBLIC_APP_URL } from "@/lib/appLinks";
import { syncedList, useSpacifySync } from "@/hooks/use-spacify-sync";
import {
  type AppEntry,
  type AppEnvEra,
  type AppEnvironmentEntry,
  type AppSceneEntry,
  type AppSurfaceEntry,
  type AppAudioEntry,
  type AppSoundEntry,
  fetchAppCatalog,
  sceneDir,
  environmentDir,
  surfaceDir,
  appDir,
} from "@/lib/appCatalog";
import { isRemoteAssetId } from "@/apps/assets/remoteAssets";
import { loadRemoteScene } from "@/apps/assets/loadRemoteScene";
import { useAssets } from "@/apps/assets/useAssets";
import {
  type SavedSceneryPreset,
  type AppSceneryPreset,
  type SceneryData,
  loadSavedSceneryPresets,
  addSavedSceneryPreset,
  removeSavedSceneryPreset,
  replaceSavedSceneryPresets,
  fetchAllAppSceneryPresets,
} from "@/lib/sceneryPresets";
import {
  encodeStateToBase62,
  buildBathUrl,
  BATH_TITLE_MAX_LENGTH,
  BATH_DESCRIPTION_MAX_LENGTH,
  type BathPayload,
} from "@/lib/shareState";
import {
  FFT_WAVE_COUNT,
  generateOceanWaveComponents,
  DYING_WAVE_COUNT,
  generateDyingWaveComponents,
  createSeededRandom,
  packOceanWaveComponents,
  addOceanSwell,
  sampleOceanWaveHeight,
  K_ALIAS_FADE_GLSL,
  type OceanWaveComponent,
} from "@/lib/ocean/fftOceanSpectrum";
import sandTextureAsset from "@/assets/sand_cc0_512.jpg.asset.json";
import { createSandTexture } from "@/lib/sandTexture";
import { buildCenterDensePlane } from "@/lib/densePlane";
import {
  RaytracedWater,
  RT_FLOOR_GLSL,
  RT_SIM_GLSL,
  RT_WATER_GLSL,
} from "@/lib/raytracedWater/RaytracedWater";
import { raytracedUnderwaterFogDensity } from "@/lib/raytracedWater/underwaterFog";
// Bundled into the build (not a /__l5e/ CDN pointer like the other
// src/assets/*.asset.json files) so the logo also shows inside the offline
// Capacitor app, where only files shipped in the APK resolve.
import appIconUrl from "@/assets/AppIconBlack.png";

declare const __BUILD_INFO__: {
  buildNumber: string;
  commit: string;
  builtAt: string;
};

// The settings dialog (and every app panel in it) is only needed once it is
// opened, so it loads as its own chunk instead of weighing on the first paint.
const SettingsPanel = lazy(() =>
  import("@/components/SettingsPanel").then((m) => ({ default: m.SettingsPanel })),
);
export const Route = createFileRoute("/")({
  component: SplashScreen,
  head: () => ({
    meta: [
      { title: "Ocean Wave Meditation" },
      {
        name: "description",
        content:
          "A calming WebGL ocean where the camera drifts on the waves. Adjust swell, time of day, and wander across the sea.",
      },
      { property: "og:title", content: "Ocean Wave Meditation" },
      {
        property: "og:description",
        content:
          "A calming WebGL ocean where the camera drifts on the waves. Adjust swell, time of day, and wander across the sea.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

// Rounded Gaussian crest boost: p=1 → pure sine, p>1 → a fuller, pointier
// crest on the wave top only. Unlike the previous phase warp this does not
// bunch the horizontal phase into near-vertical faces, which caused jagged
// side-view artifacts at grazing camera angles.
function shapedWave(theta: number, p: number) {
  if (p <= 1) return Math.sin(theta);
  const k = Math.min(1, Math.max(0, (p - 1) / 5));
  // Gaussian crest-pulse strength cut hard (was 0.28) — this, not just the
  // width/exponent/trough terms below, turned out to be the dominant
  // driver of trough dominating the cycle at high SPETS. A 20k-sample
  // numeric sweep of max point-to-point slope and "fraction of the cycle
  // spent near the flat trough" guided all four constants in this
  // function together: at max SPETS the old values spent ~38-51% of the
  // cycle near the trough (vs ~25% for plain sine, reading as crests
  // implausibly far apart); these land around 32%.
  const amount = (p - 1) * 0.08;
  const wrapped = Math.atan2(Math.sin(theta - Math.PI / 2), Math.cos(theta - Math.PI / 2));
  const width = 0.72 * (1 - k) + 0.6 * k;
  const crest = Math.exp(-(wrapped * wrapped) / (2 * width * width));
  const mean = width * 0.3989;
  const base = Math.sin(theta);
  const peakBoost = Math.pow(Math.max(base, 0), 1 + 0.8 * k) - 0.3183 * k;
  // Smooth (Stokes-like) second-harmonic term: -cos(2*theta) is +k*0.01 at
  // both the crest and the trough, so it makes the crest taller *and* the
  // trough shallower/flatter at once — the asymmetric narrow-crest,
  // broad-trough look of real swells. Unlike a fractional power split on
  // the two lobes (which has an infinite derivative right at the
  // zero-crossing and put a near-vertical kink in the mesh there, visible
  // as periodic glitching across the whole ocean), this is a pure trig
  // term: smooth everywhere, no kinks, safe at any SPETS value.
  const stokes = -Math.cos(2 * theta) * k * 0.01;
  return (
    (base + stokes + amount * (crest - mean) + k * 0.55 * peakBoost) /
    (1 + amount * 0.28 + k * 0.35 + k * 0.01)
  );
}

// DEPTH SINE's "sawtooth" waveform option: unlike shapedWave()'s symmetric
// rise/fall, this climbs smoothly for most of the cycle and then drops
// steeply right after the peak. Reuses the same "peak" sharpness dial as
// shapedWave() (SPETS) to control how much of the cycle the fall eats up —
// 1 gives a gentle ~35% fall, 6 crams it into a near-vertical ~6%.
function sawtoothWave(theta: number, p: number) {
  const twoPi = Math.PI * 2;
  let frac = (theta % twoPi) / twoPi;
  if (frac < 0) frac += 1;
  const k = Math.min(1, Math.max(0, (p - 1) / 5));
  const fallFrac = 0.35 * (1 - k) + 0.06 * k;
  const riseFrac = 1 - fallFrac;
  if (frac < riseFrac) {
    const u = frac / riseFrac;
    return -Math.cos(u * Math.PI);
  }
  const u = (frac - riseFrac) / fallFrac;
  return 1 - 2 * u;
}

// HEAVE SKEW: warps a *temporal* phase (t*speed [+ a fixed per-term offset],
// never anything that also depends on x/z) so it advances faster through the
// rising half of its cycle and slower through the falling half — a fixed
// point on the water then rises quickly to a peak and sinks back slowly,
// instead of the perfectly symmetric rise/fall a plain sine gives. This is
// intentionally applied to the temporal argument alone, *before* it's added
// to any spatial phase term: warping the combined spatiotemporal phase
// (like shapedWave()/shp()'s SPETS shaping does deliberately, for a
// different reason) would reintroduce exactly the near-vertical, phase-
// bunched mesh faces the comment on shapedWave() above warns a *previous*
// phase warp caused — because at a fixed instant, the wave's shape across
// space would then no longer be a clean, evenly-sampled sine. Warping only
// the time-dependent term keeps every spatial snapshot undistorted (the
// warp is just a constant offset from x/z's point of view) while still
// reshaping how a stationary point's height changes *over time* — exactly
// what camera heave feels. Clamped below 1 to avoid the phase going
// non-monotonic (which would fold the waveform back on itself).
function warpPhase(phase: number, skew: number): number {
  if (skew <= 0.001) return phase;
  return phase + Math.min(0.9, Math.max(0, skew)) * Math.sin(phase);
}

// VÅGFORM = SKVALPANDE (sloshing wave). One shared temporal phase drives both
// halves of the motion so they stay locked together, like water sloshing in
// a bay: sloshShift() is the back-and-forth displacement of the wave train
// along the wave direction (-1..1, +1 = carried furthest in the direction the
// dial points), sloshLevel() the rise and fall of the mean water level. The
// level is warped by SLOSH_RISE_SKEW on top of HEAVE SKEW so it climbs fast
// as the water surges forward and drains back slowly — fast enough that the
// buoyant camera (see the SKVALPANDE branch of the buoyancy spring) can't
// keep up and briefly ends up under the surface before floating back up.
// Both are temporal-only (no x/z), for the same reason warpPhase() is.
// Keep in sync with the uSlosh block in the vertex shader.
const SLOSH_SWING = 2.4; // rad of wave phase the train sloshes each way
const SLOSH_LEVEL = 1.8; // mean-level rise/fall, × WAVE AMP (m)
const SLOSH_RISE_SKEW = 0.8;
const SLOSH_DRIFT = 6; // camera's back-and-forth carry, × WAVE AMP (m)
function sloshShift(t: number, skew: number): number {
  return Math.sin(warpPhase(t * 0.45, skew));
}
function sloshLevel(t: number, skew: number): number {
  return Math.sin(warpPhase(warpPhase(t * 0.45, skew) + 0.35, SLOSH_RISE_SKEW));
}

// VÅGKURVA (apps/wave-shape): the drawn wave-shape curve. The render loop
// copies the app runtime's lookup table and eased mix in here every frame
// (and into the shader's uShapeLut/uShapeMix), so every waveHeight() call
// (buoyancy, raft, look-ahead) rides the same surface that is drawn.
const waveShapeState: { mix: number; sample: ((theta: number) => number) | null } = {
  mix: 0,
  sample: null,
};
// shapedWave() with VÅGKURVA blended in: the shape of the regular and
// spread waves. Keep in sync with shp() in the vertex shader.
function surfaceWave(theta: number, peak: number) {
  const m = waveShapeState.mix;
  const curve = waveShapeState.sample;
  if (m <= 0 || !curve) return shapedWave(theta, peak);
  if (m >= 1) return curve(theta);
  return shapedWave(theta, peak) * (1 - m) + curve(theta) * m;
}

// Gerstner-like sum of sines. Keep in sync with vertex shader.
// `realistic` swaps in the JONSWAP/FFT-ocean waveform (see
// src/lib/ocean/fftOceanSpectrum.ts) so the camera floats correctly on it
// too; `realisticComponents` is the fixed component set generated once per
// mount that both this and the vertex shader's fftHeight() sample from.
// `dying` layers the long, decaying-swell waveform on top (same idea as
// `realistic`, its own fixed component set and independent time base
// `dyingT` so DÖD VÅG TEMPO can run at its own speed) — takes precedence
// over `realistic` when both are on, matching the vertex shader's mix
// order (uDying is applied after uFft).
// `freq` is FREKVENS: a multiplier on every mode's spatial wavenumbers (and
// only those), so raising it packs more, shorter crests into the same stretch
// of water while each still passes a fixed point at the rate TEMPO sets. It
// is the one dial that reaches every waveform — VÅGPERIOD only ever scaled
// REGELBUNDEN/VIRVEL, and SPRIDD and the two FFT modes had no wavelength
// control at all. Applied on top of VÅGPERIOD where both apply.
// `standing` (VÅGFORM = STÅENDE) turns the regular waveform into a standing
// wave: the spatial pattern stays put and only its sign oscillates in time,
// so every other crest rises while its neighbours sink (antinodes in
// opposite phase, fixed nodal lines in between) instead of crests travelling
// across the water. Only applies when `regular` is on, matching uStanding in
// the vertex shader.
// `slosh` (VÅGFORM = SKVALPANDE) keeps the regular wave's rolling crests but,
// instead of letting them travel steadily one way, sloshes the whole wave
// train back and forth along the wave direction (see sloshShift()) while the
// mean water level rises and falls with it (sloshLevel()). Only applies when
// `regular` is on and `standing` is off, matching uSlosh in the vertex shader.
function waveHeight(
  x: number,
  z: number,
  t: number,
  amp: number,
  regular: boolean,
  cross: boolean,
  period: number = 1,
  peak: number = 1,
  dir: number = 0,
  realistic: boolean = false,
  realisticComponents: OceanWaveComponent[] | null = null,
  dying: boolean = false,
  dyingComponents: OceanWaveComponent[] | null = null,
  dyingAmp: number = 0,
  dyingT: number = 0,
  freq: number = 1,
  skew: number = 0,
  standing: boolean = false,
  slosh: boolean = false,
  swellAmp: number = 0,
  swellT: number = 0,
) {
  // Use compass-bearing convention (matches bearingToWorldXZ / the dial:
  // 0deg = world +z, 90deg = world +x) rather than the math-angle
  // convention, so the wave actually travels the direction the dial shows.
  // Negated: every phase term below is xr*k + t*speed (positive time
  // coefficient), and for sin(k*x + w*t) the crest position (const-w*t)/k
  // *decreases* as t grows — i.e. crests travel toward -xr, not +xr. Without
  // the negation the wave would visibly travel exactly opposite the bearing
  // the dial (and the linked SVAJ push) claim.
  const c = -Math.sin(dir),
    s = -Math.cos(dir);
  const xr = c * x + s * z;
  const zr = -s * x + c * z;
  const withSwell = (height: number) =>
    addOceanSwell(height, dyingComponents, xr, zr, swellT, freq, swellAmp);
  if (dying && dyingComponents) {
    return withSwell(sampleOceanWaveHeight(dyingComponents, xr, zr, dyingT, freq) * dyingAmp);
  }
  if (realistic && realisticComponents) {
    return withSwell(sampleOceanWaveHeight(realisticComponents, xr, zr, t, freq) * amp);
  }
  if (regular) {
    const kx = (0.12 * freq) / period;
    const kz = (0.09 * freq) / period;
    // KORSVÅG runs at the same temporal rate as the main wave (only offset
    // in phase), so a fixed point still rises and sinks in one steady rhythm
    // with it on. It used to run at 0.7 vs 0.9, and the two beat against
    // each other into uneven heave: tall swells, then near-flat stretches.
    if (standing) {
      const sx = surfaceWave(xr * kx, peak) * Math.sin(warpPhase(t * 0.9, skew)) * 2.6 * amp;
      const sz = cross
        ? surfaceWave(zr * kz, peak) * Math.sin(warpPhase(t * 0.9, skew)) * 1.4 * amp
        : 0;
      return withSwell(sx + sz);
    }
    if (slosh) {
      const sw = SLOSH_SWING * sloshShift(t, skew);
      const ux = surfaceWave(xr * kx + sw, peak) * 2.6 * amp;
      const uz = cross ? surfaceWave(zr * kz + 1.1 + sw, peak) * 1.4 * amp : 0;
      return withSwell(ux + uz + sloshLevel(t, skew) * SLOSH_LEVEL * amp);
    }
    const rx = surfaceWave(xr * kx + warpPhase(t * 0.9, skew), peak) * 2.6 * amp;
    const rz = cross ? surfaceWave(zr * kz + 1.1 + warpPhase(t * 0.9, skew), peak) * 1.4 * amp : 0;
    return withSwell(rx + rz);
  }
  const w1 = surfaceWave(xr * 0.12 * freq + warpPhase(t * 0.9, skew), peak) * 1.0;
  const w2 = surfaceWave(zr * 0.17 * freq + warpPhase(t * 0.7 + 1.3, skew), peak) * 0.75;
  const w3 =
    surfaceWave((xr * 0.22 + zr * 0.19) * freq + warpPhase(t * 1.4 + 2.1, skew), peak) * 0.5;
  const w4 =
    surfaceWave((xr * 0.31 - zr * 0.11) * freq + warpPhase(t * 1.8 + 0.4, skew), peak) * 0.35;
  return withSwell((w1 + w2 + w3 + w4) * amp);
}

// KORSVÅG buoyancy smoothing (see lib/crossSeaHeave.ts): the phase gap
// between the cross and main regular trains at (x, z), and how far the
// merged single wave the buoyancy rides sits from the real surface there.
// Only meaningful for the travelling/sloshing regular sea with KORSVÅG on
// (REGELBUNDEN, not STÅENDE, no FFT/DÖENDE VÅG); the caller checks that.
function crossSeaGapAt(x: number, z: number, dir: number, period: number, freq: number) {
  const c = -Math.sin(dir),
    s = -Math.cos(dir);
  const xr = c * x + s * z;
  const zr = -s * x + c * z;
  return crossPhaseGap(xr, zr, (0.12 * freq) / period, (0.09 * freq) / period);
}
function crossSeaHeaveCorrection(
  x: number,
  z: number,
  t: number,
  amp: number,
  period: number,
  peak: number,
  dir: number,
  freq: number,
  skew: number,
  slosh: boolean,
  gapCos: number,
  gapSin: number,
) {
  const c = -Math.sin(dir),
    s = -Math.cos(dir);
  const xr = c * x + s * z;
  const zr = -s * x + c * z;
  const kx = (0.12 * freq) / period;
  const kz = (0.09 * freq) / period;
  const T = slosh ? SLOSH_SWING * sloshShift(t, skew) : warpPhase(t * 0.9, skew);
  const real =
    surfaceWave(xr * kx + T, peak) * CROSS_MAIN_AMP * amp +
    surfaceWave(zr * kz + CROSS_PHASE_OFFSET + T, peak) * CROSS_CROSS_AMP * amp;
  const m = mergeCrossPhasors(gapCos, gapSin);
  const merged = surfaceWave(xr * kx + T + m.shift, peak) * m.amp * amp;
  return merged - real;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const v = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return v * v * (3 - 2 * v);
}

// Depth (m) of a whirlpool's center below the water around it: the typed/
// slid tornadoCenterDepth, or AUTO (0) = 1.6 x the throat width, the
// funnel's original fixed depth. Same rule as the shader's vortexDepth().
function whirlpoolCenterDepth(opening: number, centerDepth: number) {
  return centerDepth > 0 ? centerDepth : Math.max(1, opening) * 1.6;
}

// Spiral whirlpool surface used for the water whirlpool that opens up while
// swinging with TORNADO on. Keep in sync with the shader's vortex block so
// the camera rides the same even wave that is rendered. x/z are relative to
// the tornado/whirlpool's own center (the swing anchor — see the
// cameraMode==="swing" branch of the physics loop).
function whirlpoolSurfaceHeight(
  x: number,
  z: number,
  t: number,
  amp: number,
  period: number,
  opening: number,
  freq: number = 1,
  spin: number = 1,
  centerDepth: number = 0,
) {
  const op = Math.max(1, opening);
  const r = Math.hypot(x, z);
  const g = Math.exp(-(r * r) / (op * op));
  const pit = -whirlpoolCenterDepth(op, centerDepth) * g;
  const stableFade = 1 - smoothstep(220, 520, r);
  const kR = (0.12 * freq) / period;
  const arms = Math.max(1, Math.floor(kR * op * 0.6 + 0.5));
  const theta = Math.atan2(z, x);
  const phase = r * kR + t * 0.9 - spin * arms * (theta - spin * 0.35 * t);
  const a0 = Math.min(2.6 * amp, op * 0.35);
  const ring = Math.sin(phase) * a0 * stableFade * (1 - g);
  return pit + ring;
}

// Normalized (roughly -1..1, peaking at exactly 1) vertical drive for GUNGA-
// mode's pendulum, evaluated once per frame from the swing's own angle
// (theta, radians — the horizontal arc's instantaneous deflection), phase
// (t*omega, radians — the swing clock, unwrapped), and thetaMax (theta's own
// peak deflection this frame, i.e. GUNGA INTENSITET's current arc width —
// see swingAmpRadNow in the physics loop). "pendulum" is the physically-
// inspired default: y rises at both ends of the arc and dips at the bottom,
// twice per side-to-side cycle, and is always >= 0. The other shapes drive y
// directly off the swing clock's phase instead, for a simpler symmetric
// up/down motion (able to dip below GUNGA POSITION Y) once per cycle.
function swingYWaveformValue(
  kind: SwingYWaveform,
  theta: number,
  phase: number,
  thetaMax: number,
): number {
  switch (kind) {
    case "sine":
      return Math.sin(phase);
    case "triangle": {
      const x = (((phase / (2 * Math.PI)) % 1) + 1) % 1;
      return x < 0.25 ? x * 4 : x < 0.75 ? 2 - x * 4 : x * 4 - 4;
    }
    case "square":
      return Math.sin(phase) >= 0 ? 1 : -1;
    case "pendulum":
    default: {
      // Divide out thetaMax's own contribution so this always peaks at
      // exactly 1, same as every other waveform above, regardless of how
      // wide GUNGA INTENSITET happens to be swinging the arc this frame —
      // otherwise a faster/wider swing (higher intensity) would also read
      // as a taller one even with GUNGA HÖJD left untouched, coupling the
      // SPEED and HEIGHT dials together instead of keeping them independent.
      const peak = Math.max(1e-9, 1 - Math.cos(thetaMax));
      return (1 - Math.cos(theta)) / peak;
    }
  }
}

// FREAK OUT pose for one seat of the gondola ring, as an offset from where
// the camera would sit with the ride at rest (arm hanging straight down,
// ring unrotated) plus the rotation the seat has turned through — both in
// world space, ready to add onto the active camera mode's own position and
// premultiply onto the camera's look rotation. yaw is the heading captured
// when the ride started (freakOutYawRef), so every axis below is relative
// to the direction you faced then. The pivot hangs armLen meters above the ring's center; the seat
// sits ringRadius out from that center (in front for an "x"/"y" spin axis,
// to the right for "z", i.e. always perpendicular to the spin axis), so the
// spin carries it around a circle of that radius.
const _foAxisSwing = new THREE.Vector3();
const _swingHookPos = new THREE.Vector3();
const _swingRightAxis = new THREE.Vector3();
const _swingBackAxis = new THREE.Vector3();
const _swingArm = new THREE.Vector3();
const _swingForwardQuat = new THREE.Quaternion();
const _swingSideQuat = new THREE.Quaternion();
const _swingQuat = new THREE.Quaternion();
const _swingCameraQuat = new THREE.Quaternion();
const _swingIdentity = new THREE.Quaternion();
const _cordEnd = new THREE.Vector3();
const _foAxisRing = new THREE.Vector3();
const _foAxisSwing2 = new THREE.Vector3();
const _foSeat = new THREE.Vector3();
const _foArm = new THREE.Vector3();
const _foQSwing = new THREE.Quaternion();
const _foQSwing2 = new THREE.Quaternion();
const _foQRing = new THREE.Quaternion();
// The gondola's rotation relative to the arm (see FreakOutRig.gondola).
const _foQGondola = new THREE.Quaternion();
const _foTmp = new THREE.Vector3();
function freakOutPose(
  outOffset: THREE.Vector3,
  outQuat: THREE.Quaternion,
  yaw: number,
  swingAxisDeg: number,
  swingAngle: number,
  swingAxisDeg2: number,
  swingAngle2: number,
  armLen: number,
  ringRadius: number,
  ringAxis: FreakOutAxis,
  ringAngle: number,
  viewFollowsRing: boolean,
  ringTilts: boolean,
  viewFollowsSwing = true,
  facesCenter = false,
): void {
  const rightX = Math.cos(yaw),
    rightZ = -Math.sin(yaw);
  const fwdX = -Math.sin(yaw),
    fwdZ = -Math.cos(yaw);
  const a = THREE.MathUtils.degToRad(swingAxisDeg);
  _foAxisSwing.set(
    rightX * Math.cos(a) + fwdX * Math.sin(a),
    0,
    rightZ * Math.cos(a) + fwdZ * Math.sin(a),
  );
  const a2 = THREE.MathUtils.degToRad(swingAxisDeg2);
  _foAxisSwing2.set(
    rightX * Math.cos(a2) + fwdX * Math.sin(a2),
    0,
    rightZ * Math.cos(a2) + fwdZ * Math.sin(a2),
  );
  if (ringAxis === "x") _foAxisRing.set(rightX, 0, rightZ);
  else if (ringAxis === "z") _foAxisRing.set(fwdX, 0, fwdZ);
  else _foAxisRing.set(0, 1, 0);
  // Facing out, the ring's center is behind the seat; facing the center
  // (SEATS on), it's in front of it.
  const side = facesCenter ? -ringRadius : ringRadius;
  if (ringAxis === "z") _foSeat.set(rightX * side, 0, rightZ * side);
  else _foSeat.set(fwdX * side, 0, fwdZ * side);
  _foQSwing.setFromAxisAngle(_foAxisSwing, swingAngle);
  _foQSwing2.setFromAxisAngle(_foAxisSwing2, swingAngle2);
  _foQSwing.multiply(_foQSwing2);
  _foQRing.setFromAxisAngle(_foAxisRing, ringAngle);
  _foArm.set(0, -armLen, 0);
  if (ringTilts) {
    // Rigid ride: the ring tilts with the arm.
    // offset = Rswing·(arm + Rring·seat) − (arm + seat)
    outOffset.copy(_foSeat).applyQuaternion(_foQRing).add(_foArm).applyQuaternion(_foQSwing);
    outOffset.sub(_foArm).sub(_foSeat);
    _foQGondola.copy(_foQRing);
  } else {
    // Pendulum about the top of the arm: the swing only carries the ring's
    // center along the arm's arc, so every seat swings the same way
    // wherever the spin has put it, and the spin stays a level circle.
    // offset = (Rswing·arm − arm) + (Rring·seat − seat)
    outOffset.copy(_foArm).applyQuaternion(_foQSwing).sub(_foArm);
    _foTmp.copy(_foSeat).applyQuaternion(_foQRing).sub(_foSeat);
    outOffset.add(_foTmp);
    // Gondola orientation relative to the (swung) arm, so the rig's
    // root→gondola hierarchy still lands on a level, spinning ring.
    _foQGondola.copy(_foQSwing).invert().multiply(_foQRing);
  }
  // The view can tilt with the arm's swing (so the felt pivot is at the top
  // of the arm, straight above the seat), and only turns with the ring's
  // spin when viewFollowsRing is on.
  outQuat.identity();
  if (viewFollowsSwing) outQuat.copy(_foQSwing);
  if (viewFollowsRing) outQuat.multiply(_foQRing);
}
const _foOffset = new THREE.Vector3();
const _foQuat = new THREE.Quaternion();
const _foIdentity = new THREE.Quaternion();
// FREAK OUT + TORNADO chair swing: the horizontal vector from the
// whirlpool's center out to the view's (unswung) seat, and the rider's
// "down" once the seat has swung out.
const _foChairDir = new THREE.Vector3();
const _foChairDown = new THREE.Vector3();
const _foDown = new THREE.Vector3(0, -1, 0);

// FREAK OUT's ride structure, built once per WebGL mount and re-posed every
// frame (see the FREAK OUT rig block in the physics loop). The hierarchy
// mirrors freakOutPose(): root sits at the pivot and carries the arm's swing
// rotation; gondola hangs armLen below it and carries the ring's spin; align
// turns the gondola's local +Y onto the chosen spin axis, so the hub, the
// TOP RING above the seats and the seat ring with its spokes always lie
// around that axis — i.e. around the arm itself for the default "y" axis.
type FreakOutRig = {
  root: THREE.Group;
  gondola: THREE.Group;
  align: THREE.Group;
  arm: THREE.Mesh;
  hub: THREE.Mesh;
  topRing: THREE.Mesh;
  seatRing: THREE.Mesh;
  spokes: THREE.Mesh[];
  material: THREE.MeshStandardMaterial;
  // The arm and the seat posts get their own copies of material so each
  // part can be colored separately (material itself covers rings, hub and
  // spokes).
  armMaterial: THREE.MeshStandardMaterial;
  postMaterial: THREE.MeshStandardMaterial;
  ringRadius: number;
  // SEATS: one group per seat (post + suit) under align, rebuilt when the
  // count changes or the suit model finishes loading.
  seats: THREE.Group;
  seatCount: number;
  suit: THREE.Object3D | null;
  suitMaterials: THREE.Material[];
  seatPostGeo: THREE.BufferGeometry;
  // SWING FRAME: added to the scene beside root rather than under it, since
  // it stands still while the arm swings; see layoutFreakOutFrame.
  frame: THREE.Group;
  frameBeam: THREE.Mesh;
  frameLegs: THREE.Mesh[];
  frameMaterial: THREE.MeshStandardMaterial;
  frameSize: string;
  dispose: () => void;
};
const FREAK_OUT_SEAT_RING_DROP = 1.4; // seat ring/spokes sit this far below eye level
const FREAK_OUT_TOP_RING_RISE = 3; // TOP RING sits this far above eye level
const FREAK_OUT_SPOKES = 8;
const FREAK_OUT_TUBE = 0.22;
function buildFreakOutRig(): FreakOutRig {
  const material = new THREE.MeshStandardMaterial({
    color: 0xd8dde3,
    metalness: 0.6,
    roughness: 0.35,
    transparent: true,
    opacity: 0,
  });
  const root = new THREE.Group();
  const gondola = new THREE.Group();
  const align = new THREE.Group();
  root.add(gondola);
  gondola.add(align);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 20);
  const armMaterial = material.clone();
  const postMaterial = material.clone();
  const arm = new THREE.Mesh(unitCyl, armMaterial);
  root.add(arm);
  const hub = new THREE.Mesh(unitCyl, material);
  align.add(hub);
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(1, FREAK_OUT_TUBE, 12, 64), material);
  topRing.rotation.x = Math.PI / 2;
  align.add(topRing);
  const seatRing = new THREE.Mesh(new THREE.TorusGeometry(1, FREAK_OUT_TUBE, 12, 96), material);
  seatRing.rotation.x = Math.PI / 2;
  align.add(seatRing);
  const spokes: THREE.Mesh[] = [];
  for (let i = 0; i < FREAK_OUT_SPOKES; i++) {
    const spoke = new THREE.Mesh(unitCyl, material);
    align.add(spoke);
    spokes.push(spoke);
  }
  const seats = new THREE.Group();
  align.add(seats);
  // Unit height, scaled to freakOutSeatPostLength in layoutFreakOutSeats.
  const seatPostGeo = new THREE.CylinderGeometry(
    FREAK_OUT_SEAT_POST_RADIUS,
    FREAK_OUT_SEAT_POST_RADIUS,
    1,
    16,
  );
  const frameMaterial = material.clone();
  const frame = new THREE.Group();
  const frameBeam = new THREE.Mesh(unitCyl, frameMaterial);
  frame.add(frameBeam);
  const frameLegs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(unitCyl, frameMaterial);
    frame.add(leg);
    frameLegs.push(leg);
  }
  frame.visible = false;
  let disposed = false;
  root.visible = false;
  const rig: FreakOutRig = {
    root,
    gondola,
    align,
    arm,
    hub,
    topRing,
    seatRing,
    spokes,
    material,
    armMaterial,
    postMaterial,
    ringRadius: -1,
    seats,
    seatCount: -1,
    suit: null,
    suitMaterials: [],
    seatPostGeo,
    frame,
    frameBeam,
    frameLegs,
    frameMaterial,
    frameSize: "",
    dispose: () => {
      disposed = true;
      unitCyl.dispose();
      seatPostGeo.dispose();
      rig.suit?.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      });
      for (const m of rig.suitMaterials) m.dispose();
      (topRing.geometry as THREE.BufferGeometry).dispose();
      (seatRing.geometry as THREE.BufferGeometry).dispose();
      material.dispose();
      armMaterial.dispose();
      postMaterial.dispose();
      frameMaterial.dispose();
    },
  };
  // The suit is normalized once (centered, scaled to FREAK_OUT_SEAT_HEIGHT,
  // standing on the post) and given fadeable copies of its materials that
  // every seat's clone shares.
  new GLTFLoader().load(
    FREAK_OUT_SUIT_URL,
    (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const faded = mats.map((m) => {
          const c = m.clone();
          c.transparent = true;
          c.opacity = 0;
          rig.suitMaterials.push(c);
          return c;
        });
        mesh.material = Array.isArray(mesh.material) ? faded : faded[0];
      });
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const k = FREAK_OUT_SEAT_HEIGHT / Math.max(1e-6, size.y);
      model.position.set(-center.x * k, -box.min.y * k, -center.z * k);
      model.scale.setScalar(k);
      const suit = new THREE.Group();
      suit.add(model);
      rig.suit = suit;
      rig.seatCount = -1;
    },
    undefined,
    (err) => console.warn("FREAK OUT: could not load the seat model", err),
  );
  return rig;
}
const FREAK_OUT_SUIT_URL = `${appDir("suit")}/${encodeURIComponent("Bathing Suit")}.glb`;
// With SEATS on, the seat ring is lifted above the riders and each seat
// hangs from it on a post, like a chair swing: the post drops from the
// ring, just behind the rider, and stops FREAK_OUT_SEAT_POST_GAP above the
// suit, which sits under the view. The ring's height follows the post's
// length.
const FREAK_OUT_SEAT_TOP = -0.25; // the suit's top sits this far below eye level
const FREAK_OUT_SEAT_HEIGHT = 0.85; // the suit is scaled to this height
const FREAK_OUT_SEAT_POST_GAP = 0.3; // the post ends this far above the suit's top
function freakOutSeatRingY(postLength: number): number {
  return FREAK_OUT_SEAT_TOP + FREAK_OUT_SEAT_POST_GAP + postLength;
}
const FREAK_OUT_SEAT_POST_RADIUS = 0.1;
const FREAK_OUT_SEAT_POST_INSET = 0.2; // post hangs this far inward, at the suit's back
const _foSeatBase = new THREE.Vector3();
const _foSeatPos = new THREE.Vector3();
const _foAlignInv = new THREE.Quaternion();
// Spreads count seats evenly round the seat ring. viewSeatAngle is how far
// round the ring (about the spin axis) the view's seat sits from seat 1;
// the view itself is always at _foSeat in the gondola's frame, so seat i
// sits (i·2π/count − viewSeatAngle) further round from there.
function layoutFreakOutSeats(
  rig: FreakOutRig,
  count: number,
  viewSeatAngle: number,
  postLength: number,
  // FREAK OUT + TORNADO chair swing: how far every seat swings out (rad).
  swingOut = 0,
): void {
  if (rig.seatCount !== count) {
    rig.seatCount = count;
    rig.seats.clear();
    for (let i = 0; i < count; i++) {
      const seat = new THREE.Group();
      const post = new THREE.Mesh(rig.seatPostGeo, rig.postMaterial);
      seat.add(post);
      if (rig.suit) seat.add(rig.suit.clone());
      rig.seats.add(seat);
    }
  }
  // The view's seat in align's frame (whose +Y is the spin axis).
  _foAlignInv.copy(rig.align.quaternion).invert();
  _foSeatBase.copy(_foSeat).applyQuaternion(_foAlignInv).setY(0);
  if (_foSeatBase.lengthSq() < 1e-9) _foSeatBase.set(0, 0, -1);
  _foSeatBase.setLength(rig.ringRadius);
  const ringY = freakOutSeatRingY(postLength);
  rig.seats.children.forEach((seat, i) => {
    _foSeatPos.copy(_foSeatBase).applyAxisAngle(_foUp, (i / count) * Math.PI * 2 - viewSeatAngle);
    seat.position.set(_foSeatPos.x, ringY, _foSeatPos.z);
    // Face the seat (and the suit's front, +Z) in toward the ring's
    // center, like the view.
    // Swinging out about the ring tips the seat's bottom away from the
    // center (local −Z).
    seat.rotation.set(swingOut, Math.atan2(-_foSeatPos.x, -_foSeatPos.z), 0, "YXZ");
    const [post, suit] = seat.children;
    post.scale.set(1, postLength, 1);
    post.position.set(0, -postLength / 2, -FREAK_OUT_SEAT_POST_INSET);
    if (suit) suit.position.y = FREAK_OUT_SEAT_TOP - FREAK_OUT_SEAT_HEIGHT - ringY;
  });
}
const _foUp = new THREE.Vector3(0, 1, 0);
const FREAK_OUT_MAX_SEATS = 32;
const FREAK_OUT_MAX_SEAT_POST = 30;
function freakOutSeatPostLengthClamp(n: number): number {
  return Math.min(FREAK_OUT_MAX_SEAT_POST, Math.max(0.5, Number.isFinite(n) ? n : 1.9));
}
// Sets a FREAK OUT part's color from a "#rrggbb" setting, skipping the
// parse when it hasn't changed.
function freakOutTint(m: THREE.Material, hex: string): void {
  if (m.userData.tint === hex) return;
  m.userData.tint = hex;
  (m as THREE.MeshStandardMaterial).color?.set(hex);
}
function freakOutSeatCountClamp(n: number): number {
  return Math.min(FREAK_OUT_MAX_SEATS, Math.max(1, Math.round(n) || 1));
}
const _foSpokeAxis = new THREE.Vector3(1, 0, 0);
// SWING FRAME, in its own frame: the beam runs along local X (turned onto
// the swing's axis when posed) at the pivot, the arm's top. It's sized
// from the arm so it always clears the ride: the legs reach
// FREAK_OUT_FRAME_BELOW below the gondola, the beam is wide enough for the
// ring to swing between the two ends, and each end's pair of legs splays
// out along the swing into an A.
const FREAK_OUT_FRAME_BELOW = 3;
const _foFrameA = new THREE.Vector3();
const _foFrameB = new THREE.Vector3();
const _foFrameDir = new THREE.Vector3();
// Stretches a unit cylinder into a strut from a to b.
function freakOutStrut(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number): void {
  _foFrameDir.subVectors(b, a);
  const len = Math.max(1e-6, _foFrameDir.length());
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(_foUp, _foFrameDir.multiplyScalar(1 / len));
}
function layoutFreakOutFrame(rig: FreakOutRig, armLen: number, ringRadius: number): void {
  const height = armLen + FREAK_OUT_FRAME_BELOW;
  const halfWidth = Math.max(0.5, ringRadius) + 1.5 + 0.1 * armLen;
  const halfLength = 0.35 * height;
  const key = `${height.toFixed(3)}|${halfWidth.toFixed(3)}`;
  if (rig.frameSize === key) return;
  rig.frameSize = key;
  const r = Math.min(1.5, 0.2 + 0.01 * armLen);
  freakOutStrut(
    rig.frameBeam,
    _foFrameA.set(-halfWidth - r, 0, 0),
    _foFrameB.set(halfWidth + r, 0, 0),
    r * 1.25,
  );
  rig.frameLegs.forEach((leg, i) => {
    const x = i < 2 ? -halfWidth : halfWidth;
    const z = i % 2 ? halfLength : -halfLength;
    freakOutStrut(leg, _foFrameA.set(x, 0, 0), _foFrameB.set(x, -height, z), r);
  });
}
// seatRingY is the seat ring's height relative to eye level: below the
// riders normally, above them with SEATS on (see freakOutSeatRingY).
function layoutFreakOutRig(
  rig: FreakOutRig,
  armLen: number,
  ringRadius: number,
  seatRingY: number,
): void {
  rig.arm.scale.set(0.35, Math.max(0.001, armLen), 0.35);
  rig.arm.position.set(0, -armLen / 2, 0);
  rig.gondola.position.set(0, -armLen, 0);
  const topY = Math.max(FREAK_OUT_TOP_RING_RISE, seatRingY + 1.8);
  const hubLen = FREAK_OUT_SEAT_RING_DROP + topY;
  rig.hub.scale.set(0.45, hubLen, 0.45);
  rig.hub.position.set(0, (topY - FREAK_OUT_SEAT_RING_DROP) / 2, 0);
  const r = Math.max(0.5, ringRadius);
  if (Math.abs(rig.ringRadius - r) > 1e-3) {
    rig.ringRadius = r;
    // Rebuilt rather than scaled so the tube keeps its thickness.
    rig.seatRing.geometry.dispose();
    rig.seatRing.geometry = new THREE.TorusGeometry(r, FREAK_OUT_TUBE, 12, 96);
    rig.topRing.geometry.dispose();
    rig.topRing.geometry = new THREE.TorusGeometry(Math.max(1, r * 0.5), FREAK_OUT_TUBE, 12, 64);
  }
  rig.seatRing.position.set(0, seatRingY, 0);
  rig.topRing.position.set(0, topY, 0);
  rig.spokes.forEach((spoke, i) => {
    const a = (i / rig.spokes.length) * Math.PI * 2;
    spoke.scale.set(0.12, r, 0.12);
    spoke.position.set((Math.cos(a) * r) / 2, seatRingY, (Math.sin(a) * r) / 2);
    _foSpokeAxis.set(Math.cos(a), 0, Math.sin(a));
    spoke.quaternion.setFromUnitVectors(_foUp, _foSpokeAxis);
  });
}

// Original PlaneGeometry extents the water/cloud meshes are built at; the
// live YTA (surface area) setting rescales each mesh by surfaceArea/base so
// the *resulting* on-screen size matches the dial regardless of how finely
// each mesh happens to be subdivided.
//
// The ocean mesh is split into two tiers instead of one scaled plane: a
// small, finely-tessellated OCEAN_BASE_SIZE square that always stays at
// scale 1 (so its ~3.75-unit vertex spacing keeps resolving the wave's
// shortest ~20-unit wavelength), and a coarse ring around it — reusing the
// same material — whose outer radius RUMSSTORLEK/surfaceArea controls, to
// push the horizon edge out. Stretching a single low-segment plane to reach
// a huge surfaceArea (as this used to do) also stretches its vertex
// spacing by the same factor: at the default 150,000m surfaceArea that was
// ~470 world units between adjacent vertices, so the wave phase (evaluated
// per-vertex in world space) was sampled far below its own Nyquist rate —
// aliasing the whole visible surface into flat, blocky facets instead of
// smooth waves.
//
// The ring's inner radius is fixed at OCEAN_FAR_INNER_RADIUS (not scaled
// with surfaceArea, unlike the old single-plane approach) so it can't
// shrink inside the near tier's own still-wavy area — it only ever starts
// where the near tier's amplitude has already faded to exactly 0 (see
// ampFade in the vertex shader), so the ring can stay coarse and flat
// without a seam or clipping through a wave trough/crest. Half of
// OCEAN_BASE_SIZE reaches every straight edge of the near tier with no
// gap; the ring only overlaps the near tier in its four diagonal corners
// (out to OCEAN_BASE_SIZE/√2), comfortably past the ~500-unit farthest
// possible ampFade radius (vortex mode's), so that overlap is always
// zero-amplitude on both sides and harmless.
const OCEAN_BASE_SIZE = 1200;
const OCEAN_FAR_INNER_RADIUS = OCEAN_BASE_SIZE / 2;
const CLOUD_BASE_SIZE = 200000;
// The seafloor plane's fixed extent (see floorGeo). The sky cloud deck and
// every VÄRLDSGRÄNS extend layer are built at exactly this size too, so the
// top layer always covers the same area as the bottom regardless of YTA.
const FLOOR_SIZE = 900000;

// TORNADO CLOUD's shape, relative to whichever tornado mode's own radius is
// currently active (tornadoCloudX/Y/Z/Radius/Angle in the physics loop):
// the wide top sits a bit outside the actual orbit (so the orbiting camera
// grazes/enters its wall rather than always staying outside it) and the
// narrow tip is a small fraction of that, never a literal zero-width point.
const TORNADO_CLOUD_TOP_SCALE = 1.15;
const TORNADO_CLOUD_TIP_RATIO = 0.1;
// Vertical extent as a multiple of the radius — tall and narrow, like a real
// funnel cloud, rather than a squat cone.
const TORNADO_CLOUD_HEIGHT_SCALE = 2.2;

// Perf-diagnostic kill switch for the DATE & TIME TRAVEL feature (its
// once-a-minute tick effect and the clock button/dialog in the HUD).
// It was previously suspected of contributing to reported lag, but the
// component has since had its own known perf issues fixed (60s tick,
// memoized label, dialog unmounted while closed) and the unrelated
// "live viewer count/likes" ticker re-renders were the more likely cause.
// RE-ENABLED (false) for a fresh trial now that other perf fixes have
// landed. If it turns out to still cause lag on a real device, flip this
// back to true — that alone fully disables it again, no other changes
// needed.
const CLOCK_DISABLED_FOR_PERF_TEST = false;

// VÄRLDSGRÄNS (world boundary): wraps `value` back into [-half, half) once it
// crosses either edge, teleporting to the opposite side instead of just
// clamping — e.g. crossing +half re-enters at -half plus whatever the camera
// overshot by, so a fast pass through the boundary never loses momentum.
// Used for x/z always, and for y whenever worldBoundaryYExtend is off (see
// the animate() loop below) or the seamless extension is on but the camera
// still somehow overshoots several boundary-widths in one frame.
function wrapAxis(value: number, half: number): number {
  if (!(half > 0)) return value;
  const period = half * 2;
  return ((((value + half) % period) + period) % period) - half;
}

// Moves `value` toward `target` at a constant `rate` (units/s), snapping
// exactly onto it once within one frame's step instead of asymptotically
// approaching forever — used by the TORNADO SEQUENCE state machine so each
// phase reaches its target radius/lift height in finite time.
function stepToward(value: number, target: number, rate: number, dt: number): number {
  const diff = target - value;
  const step = Math.max(0, rate) * dt;
  if (Math.abs(diff) <= step) return target;
  return value + Math.sign(diff) * step;
}

// VÄRLDSGRÄNS's y-extension: rather than a hard wrap, more instances of the
// same sky-cloud layer (see EXTEND_CLOUD_LAYER_COUNT below, and the skyClouds
// setup + animate() loop) tile every EXTEND_CLOUD_LAYER_SPACING meters of
// altitude around wherever the camera currently is, so climbing or diving
// forever always has another cloud deck coming up — the wrap at
// ±worldBoundaryHeight becomes invisible since every altitude already looks
// the same as any other. cloudLayerJitter gives each altitude band's layer a
// small, deterministic (same index -> same offset every time) horizontal
// offset so passing through many bands doesn't read as the exact same cloud
// pattern repeating in place — same trick as hashing in the wave/noise code
// above, just used to pick a *position* instead of a value.
const EXTEND_CLOUD_LAYER_SPACING = 500;
const EXTEND_CLOUD_LAYER_COUNT = 5;
// Display order for the top camera mode dropdown — independent of
// CAMERA_MODES' own order (which cycleCameraMode/the KAMERA settings dial
// still cycle through), so it reads top to bottom as
// SIMMARE/GUNGA/FLYG/BODYFLIGHT regardless of how CAMERA_MODES itself is
// ordered.
const CAMERA_MODE_TAB_ORDER: CameraMode[] = ["float", "swing", "noclip", "bodyflight"];
// BODYFLIGHT updraft particles: a fixed pool of this many points is always
// allocated; LUFTSTRÖM only sets how many of them are drawn, so a stronger
// updraft shows more particles without ever adding scene objects.
const BODYFLIGHT_MAX_PARTICLES = 2400;
// Half-width (m) of the square column of air around the body the particles
// live in; ones that drift out wrap round to the opposite side.
const BODYFLIGHT_PARTICLE_HALF = 28;
// BODYFLIGHT updraft physics. Drag is k·Cd·v² with k chosen so a flat body
// (Cd 1) hangs still in a 50 m/s updraft at 1 g — about what a real wind
// tunnel blows. Standing up (Cd 0.3) or diving head down (Cd 0.2) catches
// far less air, so the same updraft no longer holds the body up. The
// updraft thins out with height above the ground over AIR_FALLOFF meters, so
// a flat body settles at the height where the air just holds it.
const BODYFLIGHT_DRAG = 9.81 / (50 * 50);
const BODYFLIGHT_CD_FLAT = 1;
const BODYFLIGHT_CD_UPRIGHT = 0.3;
const BODYFLIGHT_CD_HEAD_DOWN = 0.2;
const BODYFLIGHT_AIR_FALLOFF = 150;
// Sideways glide (m/s) at full KROPP bank.
const BODYFLIGHT_BANK_SPEED = 10;
function cloudLayerJitter(layerIndex: number): { x: number; z: number } {
  const s1 = Math.sin(layerIndex * 12.9898) * 43758.5453;
  const s2 = Math.sin(layerIndex * 78.233) * 12543.231;
  return {
    x: (s1 - Math.floor(s1) - 0.5) * 8000,
    z: (s2 - Math.floor(s2) - 0.5) * 8000,
  };
}

// Full width of the water plane. VATTEN ÖVER HELA VÄRLDEN on (the default):
// the world's full side length (2 x VÄRLDSGRÄNS's worldBoundarySize, since
// the camera wraps at ±worldBoundarySize) times WATER_WORLD_SCALE, so the
// water reaches past the world edge in every direction. Off: the older
// behavior, clipped to RUMSSTORLEK/surfaceArea — cheaper on weak GPUs since
// fewer far-off water pixels get shaded.
const WATER_WORLD_SCALE = 1.25;
function waterPlaneExtent(fullWorld: boolean, worldBoundarySize: number, surfaceArea: number) {
  return fullWorld ? Math.max(50, worldBoundarySize) * 2 * WATER_WORLD_SCALE : surfaceArea;
}

// Builds the far ocean ring at the given outer extent (see waterPlaneExtent)
// — RUMSSTORLEK/surfaceArea, or the whole world when VATTEN ÖVER HELA VÄRLDEN is on
// extent — see OCEAN_FAR_INNER_RADIUS above for why this is a ring (fixed
// inner radius) rebuilt on change, not a plane scaled from origin.
function buildFarOceanGeometry(extent: number) {
  const outerRadius = Math.max(OCEAN_FAR_INNER_RADIUS + 1, extent / 2);
  const geo = new THREE.RingGeometry(OCEAN_FAR_INNER_RADIUS, outerRadius, 64, 1);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// SLUMPA VÅGOR off (default): the FFT wave modes (REALISTISKA VÅGOR/DÖENDE
// VÅG) are generated from these fixed seeds instead of Math.random(), so the
// component set — and the exact wave shape/heave rhythm it produces — is the
// same every load rather than reshuffling each time. Two distinct seeds so
// the two generators don't happen to draw the same sequence of values.
const FFT_WAVE_SEED = 20260108;
const DYING_WAVE_SEED = 19700101;

// Exported so routes/bathing.$payload.tsx can seed the same localStorage
// keys with a decoded shared-link state before this route's own component
// (which reads them once at mount via loadSettings/loadCameraPose below)
// ever renders.
export const STORAGE_KEY = "aquafulness:settings:v1";
// localStorage: the bath-link payloads this browser has already seeded
// STORAGE_KEY from (routes/bathing.$payload.bathe.tsx), newest first. The
// address bar keeps pointing at the bath link after entering it (e.g. from
// the splash's "Start bath"), and the browser or installed app reopens that
// same link later, so without this every reload, restored tab or relaunch
// would seed the link's snapshot again and throw away whatever was
// autosaved since (e.g. FREAK OUT's colors and seats). Only a link this
// browser hasn't opened before boots into its own state.
export const SEEDED_PAYLOAD_KEY = "aquafulness:seededBathPayloads:v1";
export const SEEDED_PAYLOAD_MAX = 20;

// Labels for the bottom drawer's two non-camera-mode settings tabs (see
// CameraDrawerTab) besides TORNADO.
const DRAWER_EXTRA_TAB_LABEL_KEYS = {
  torus: "dial.env.torusRings",
  sky: "hud.drawerTab.sky",
  level: "hud.drawerTab.level",
} as const;
// Parse a "#rrggbb" hex string into normalized [0,1] RGB. Falls back to a
// neutral sand tone on malformed input rather than throwing.
function hexToRgbNorm(hex: string): [number, number, number] {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return [0.6, 0.55, 0.45];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// A loadable scene lives in public/apps/<appId>/scenes/<id>/<id>.glb (or
// <id>.gltf, for scenes exported with external .bin/texture files instead of
// a single binary blob) with an optional
// public/apps/<appId>/scenes/<id>/manifest.json describing where/how to
// place it. The list of available scenes (and which app each ships with)
// comes from walking every installed app's own manifest.json — see
// src/lib/appCatalog.ts's fetchAppCatalog / AppSceneEntry.
// One named player start point, listed under a scene manifest's "locations"
// (or "places" — either key is accepted) array. yaw is in radians, matching
// yawRef; omitted fields default to 0.
type RawSpawnLocation = {
  id?: string;
  name?: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
};
export type SpawnLocation = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
};
type SceneManifest = {
  name?: string;
  // World placement of the loaded model. rotation is in degrees.
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  // Optional bobbing. The model only moves when `amp` is given (non-zero);
  // omitted, false, true or any object without amp → perfectly static.
  //   { follow: true, amp }        → rides the wave surface at its position
  //   { amp }                      → same (follow defaults to true)
  //   { follow: false, amp, speed} → simple vertical sine bob
  bob?: boolean | { follow?: boolean; amp?: number; speed?: number };
  // Named respawn points for this scene — the "Locations"/"Places" list the
  // respawn button's picker cycles through. Either key is accepted so scene
  // authors can use whichever reads better.
  locations?: RawSpawnLocation[];
  places?: RawSpawnLocation[];
};

// Fixed world position of the "watercraft" camera mode's raft — see the
// cameraMode==="watercraft" wiring in the render loop and mode-switch effect
// below, and WatercraftRig in src/lib/watercraft/. A little off from world
// origin (DEFAULT_SPAWN_LOCATION below) so it's visible in the distance from
// the default spawn in "float" mode, without sitting exactly on top of it.
const WATERCRAFT_RAFT_X = 0;
const WATERCRAFT_RAFT_Z = -30;

// Look yaw on a first start (no saved camera pose): turned 180° from world -z
// so the player initially faces the opposite way.
const DEFAULT_START_YAW = Math.PI;

// Where the player starts on a true first start (no saved settings and no
// saved camera pose): the runtime half of the "Strandpark" state export
// that DEFAULTS mirrors, so a fresh install opens looking exactly like it.
const FIRST_START_POSE: CameraPose = {
  x: 34.811963787462446,
  y: -0.660333062409336,
  z: -6.205494286536123,
  yaw: 3.166723342940864,
  pitch: 0.038964467019962666,
};
const FIRST_START_SURGE_DIR = { x: 0.9510381771772541, z: -0.30907343067848086 };

// Respawn falls back to this single "Spawn" point at world origin whenever a
// scene has no manifest, or its manifest lists no locations/places.
const DEFAULT_SPAWN_LOCATION: SpawnLocation = {
  id: "spawn",
  name: "Spawn",
  x: 0,
  y: 0,
  z: 0,
  yaw: DEFAULT_START_YAW,
};

// A manifest's locations/places are written in the scene's own coordinates,
// so they move, turn and scale along with the model (applyManifest below):
// "x": 0, "z": 0 is the model's origin wherever the manifest places it, and
// "yaw" is relative to the model's facing. y stays a world height (0 = the
// water line) so a spawn point floats on the water rather than jumping by
// the manifest's position[1], which only lifts/sinks the model itself.
// A manifest with no locations spawns at the model's origin — unless the
// .glb has "Spawn"/"Start" nodes, which take over once the model has loaded
// (sceneSpawnLocations below).
function resolveSpawnLocations(manifest: SceneManifest | null | undefined): SpawnLocation[] {
  if (!manifest) return [DEFAULT_SPAWN_LOCATION];
  const raw = manifest.locations ?? manifest.places ?? [];
  const d2r = (d: number) => (d * Math.PI) / 180;
  const p = manifest.position ?? [0, 0, 0];
  const r = manifest.rotation ?? [0, 0, 0];
  const euler = new THREE.Euler(d2r(r[0] ?? 0), d2r(r[1] ?? 0), d2r(r[2] ?? 0));
  const s = manifest.scale ?? 1;
  const scale = Array.isArray(s)
    ? new THREE.Vector3(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1)
    : new THREE.Vector3(s, s, s);
  const toWorld = (loc: Omit<SpawnLocation, "id" | "name">) => {
    const v = new THREE.Vector3(loc.x, 0, loc.z).multiply(scale).applyEuler(euler);
    return {
      x: v.x + (p[0] ?? 0),
      y: loc.y,
      z: v.z + (p[2] ?? 0),
      yaw: loc.yaw + euler.y,
    };
  };
  const resolved = raw
    .map((loc, i) => {
      const name = loc.name?.trim() || `${DEFAULT_SPAWN_LOCATION.name} ${i + 1}`;
      return {
        id: loc.id?.trim() || name,
        name,
        ...toWorld({ x: loc.x ?? 0, y: loc.y ?? 0, z: loc.z ?? 0, yaw: loc.yaw ?? 0 }),
      };
    })
    .filter((loc) => loc.id.length > 0);
  if (resolved.length > 0) return resolved;
  return [{ ...DEFAULT_SPAWN_LOCATION, ...toWorld({ ...DEFAULT_SPAWN_LOCATION }) }];
}

// The full spawn list once the scene's model is loaded and placed: the
// .glb's own "Spawn"/"Start" nodes first, then the manifest's locations.
function sceneSpawnLocations(manifest: SceneManifest, model: THREE.Object3D): SpawnLocation[] {
  const listed = (manifest.locations ?? manifest.places ?? []).length > 0;
  return mergeSpawnLocations(collectSpawnNodes(model), resolveSpawnLocations(manifest), listed);
}

// Resolved bob settings the animation loop consumes; null means static.
type BobConfig = { follow: boolean; amp: number; speed: number };
function resolveBob(bob: SceneManifest["bob"]): BobConfig | null {
  // A scene only moves when its manifest gives an explicit, non-zero amp —
  // `bob: true`, `{ follow: false }` etc. without one keep it perfectly still
  // rather than falling back to a default 1m bob.
  if (!bob || bob === true || bob.amp === undefined || bob.amp === 0) return null;
  return { follow: bob.follow ?? true, amp: bob.amp, speed: bob.speed ?? 1 };
}

// Apply a scene manifest's transform to a loaded model root.
function applyManifest(obj: THREE.Object3D, m: SceneManifest) {
  const d2r = (d: number) => (d * Math.PI) / 180;
  const p = m.position ?? [0, 0, 0];
  obj.position.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);
  const r = m.rotation ?? [0, 0, 0];
  obj.rotation.set(d2r(r[0] ?? 0), d2r(r[1] ?? 0), d2r(r[2] ?? 0));
  const s = m.scale ?? 1;
  if (Array.isArray(s)) obj.scale.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
  else obj.scale.setScalar(s);
}

// Free all GPU resources held by a loaded model subtree.
function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    const mats = Array.isArray(mat) ? mat : [mat];
    for (const m of mats) {
      for (const key of Object.keys(m) as (keyof THREE.Material)[]) {
        const val = (m as unknown as Record<string, unknown>)[key];
        if (val instanceof THREE.Texture) val.dispose();
      }
      m.dispose();
    }
  });
}

// A real (3D) skybox environment lives under
//   public/apps/<appId>/environments/<env>/<era>/<time>/skybox.png  (+ manifest.json)
// and the tree of available environments/eras/times (and which app each
// ships with) comes from walking every installed app's own manifest.json —
// see src/lib/appCatalog.ts's fetchAppCatalog / AppEnvironmentEntry. The
// skybox is rendered as the scene's equirectangular background so it
// responds correctly to camera rotation, unlike the flat DOM backdrop which
// stays fixed on screen.
type EnvManifest = {
  name?: string;
  // If set, the water/lighting palette snaps to this time-of-day (0..1).
  timeOfDay?: number;
  // Horizontal rotation of the panorama, in degrees, to align the sun/horizon.
  rotationY?: number;
  // Skybox image filename within the leaf folder (defaults to skybox.png).
  image?: string;
};

// A water-surface reflection preset lives at
//   public/apps/<appId>/surfaces/<id>/surface.png  (+ manifest.json)
// and the list (and which app each ships with) comes from walking every
// installed app's own manifest.json — see src/lib/appCatalog.ts's
// fetchAppCatalog / AppSurfaceEntry. The photo is sampled along the
// reflection vector to fake a richer environment reflection than the flat
// horizon→sky gradient.
type SurfaceManifest = {
  name?: string;
  // How strongly the photo replaces the gradient reflection (0..1, default 0.6).
  strength?: number;
  // Surface image filename within the folder (defaults to surface.png).
  image?: string;
};

// VÅGPRESET bundles — everything the wave-only preset selector applies in
// one step. "standard" is this app's current default; "legacy" restores the
// exact wave settings from before that change (tall, fast REGELBUNDEN
// waves, crossed) for anyone who preferred the original feel.
//
// applyWavePreset() re-derives every field below straight from this object
// on every WAVE PRESET dial click, so "standard" — the default, active on
// every fresh load — must exactly match DEFAULTS' own real values for any
// field that also has its own independent, dedicated toggle elsewhere
// (REALISTIC WAVES, CROSS WAVE, ...): otherwise simply touching the dial
// silently fights whatever the user set that toggle to, no matter which
// preset they land on. Already bitten twice — realisticWaves (a "standard"
// bundled with it true would re-enable the expensive FFT wave simulation:
// a 32-term sum per vertex, up to 6x per fragment for caustics) and
// regularCross — so "standard" keeps both off, matching DEFAULTS exactly.
// "legacy" intentionally differs on both (see its own historical-snapshot
// purpose above) since selecting it is itself a deliberate, explicit choice
// — that's not the same failure mode as the default preset drifting from
// the default settings. DÖENDE VÅG (dying wave) is a newer, separate
// overlay and defaults off in both presets — turn it on explicitly to layer
// a long, slow, dying swell on top of whichever base preset is active.
const WAVE_PRESETS: Record<
  WavePresetName,
  Pick<
    Persisted,
    | "waveAmp"
    | "waveSpeed"
    | "waveFreq"
    | "waveTravel"
    | "regularWaves"
    | "realisticWaves"
    | "dyingWave"
    | "dyingWaveAmp"
    | "dyingWaveSpeed"
    | "swellAmp"
    | "swellSpeed"
    | "regularCross"
    | "standingWaves"
    | "sloshWaves"
    | "regularPeriod"
    | "wavePeak"
  >
> = {
  standard: {
    waveAmp: 0.5,
    waveSpeed: 2.8,
    waveFreq: 1,
    waveTravel: 1,
    regularWaves: true,
    realisticWaves: false,
    dyingWave: false,
    dyingWaveAmp: 1.2,
    dyingWaveSpeed: 0.6,
    swellAmp: 0,
    swellSpeed: 0.6,
    regularCross: false,
    standingWaves: false,
    sloshWaves: false,
    regularPeriod: 1,
    wavePeak: 1,
  },
  legacy: {
    waveAmp: 2.0,
    waveSpeed: 5,
    waveFreq: 1,
    waveTravel: 1,
    regularWaves: true,
    realisticWaves: false,
    dyingWave: false,
    dyingWaveAmp: 1.2,
    dyingWaveSpeed: 0.6,
    swellAmp: 0,
    swellSpeed: 0.6,
    regularCross: true,
    standingWaves: false,
    sloshWaves: false,
    regularPeriod: 1,
    wavePeak: 1,
  },
};

const DEFAULTS: Persisted = {
  ...DECORATIONS_DEFAULTS,
  ...WAVE_PRESETS.standard,
  wavePreset: "standard",
  // Overrides on top of the "standard" wave preset — the app's default
  // initial state (see aquafulness-state export) tunes these away from that
  // preset's own values. All DEFAULTS values mirror the "Strandpark" state
  // export (sceneId Strandpark2), the app's first-start state.
  waveAmp: 0.34,
  waveSpeed: 4.84,
  waveFreq: 2.58,
  wavePeak: 3,
  // Off by default: the FFT wave modes stay the same fixed shape every load
  // (see FFT_WAVE_SEED/DYING_WAVE_SEED above) rather than reshuffling.
  randomizeWaves: false,
  timeOfDay: 0.5,
  bobSpeed: 2.8,
  buoyAmp: 2.8,
  heightOffset: 0,
  submergeAmp: 0,
  waveAnticipation: 2,
  camOffX: 0,
  camOffY: -0.1,
  camOffZ: 0,
  audioOn: true,
  audioVol: 0.8,
  audioSyncSpeed: false,
  audioSpatial: false,
  waterSoundIdx: 2,
  waterColorIdx: 4,
  customWaterTypes: [],
  waterOpacity: 1,
  waterMaterialTintColor: "#2a89b8",
  waterMaterialTintOpacity: 0,
  waterColorAlpha: 0,
  waveBgCustomColor: "",
  waveBgOpacity: 0.5,
  foamAmount: 0,
  foamCoverage: 0.5,
  foamScale: 1,
  foamColor: "#f2faff",
  detailWaves: 0,
  detailScale: 1,
  waterHue: 0,
  waterSat: 0.95,
  waterBright: 1,
  surfBright: 1,
  surfSat: 1,
  turbidity: 0,
  bottomIdx: 6,
  leanEnabled: false,
  // Off by default: an optional "swimming goggles" overlay — static water
  // droplets on the lens, plus an optional whole-screen blur (0 = none).
  gogglesOn: false,
  gogglesBlur: 0,
  // On by default: droplets just keep falling and wrap from the top for an
  // unbroken continuous stream, rather than fading out approaching the
  // waterline and recycling above it.
  gogglesLoop: true,
  // Maps to a droplet count via GogglesOverlay's MIN_DROPLETS/MAX_DROPLETS —
  // 0.5 lands on 22, this effect's original fixed count.
  gogglesIntensity: 0.5,
  // Caps the main render loop's renderer.render() calls (and the droplet
  // overlay's own update loop) to this many fps while SIMGLASÖGON is on —
  // a lower, movie-like frame rate trades a bit of motion smoothness for
  // meaningfully less GPU/thermal load during the effect. Has no effect at
  // all while SIMGLASÖGON is off.
  gogglesFpsCap: 25,
  ...HOOD_DEFAULTS,
  // General performance controls, independent of SIMGLASÖGON: targetFps caps
  // renderer.render() calls at all times (not just while goggles are on —
  // see the fpsCap logic in the animate() loop below), and resolutionScale
  // multiplies the renderer's pixel ratio to trade sharpness for GPU load.
  // Both default to a conservative preset since this scene is expensive
  // (FFT ocean, reflections, torus rings) and many devices can't sustain a
  // full-resolution 60fps render.
  targetFps: 25,
  resolutionScale: 0.5,
  // Off by default: see lowGraphicsMode's doc comment in settingsShared.ts.
  lowGraphicsMode: false,
  // Off by default like every other optional shading extra below (caustics,
  // chromatic aberration, torus rings, mid clouds) — this fbm-based
  // micro-chop + foam layer runs two 3-octave noise samples plus another for
  // foam, all per fragment, over the entire visible ocean surface. Real,
  // always-on GPU cost that had been the one exception to this file's
  // otherwise consistent "expensive extras stay opt-in" default policy.
  waveHighQuality: false,
  backdropIdx: 0,
  wakeLock: true,
  camFov: 77,
  camNear: 1.781,
  camFar: 100000,
  waveDir: 265.8681519256307,
  floorDepth: 28,
  floorTexture: true,
  floorLighting: true,
  floorCloudsAnimated: false,
  depthSineOn: false,
  depthSineAmp: 2,
  depthSineFreq: 0.2,
  depthSineSpeed: 1,
  depthSineInterval: 1,
  depthSinePeak: 1,
  depthSineWaveform: "sine",
  waterLevelOffset: 0,
  depthDriftSpeed: 0,
  depthDriftSineOn: false,
  depthDriftSineAmp: 20,
  depthDriftSineSpeed: 0.32,
  depthDriftSinePhase: 0,
  hideWater: false,
  midCloudsOn: false,
  midCloudsHeight: 0.5,
  skyCloudsOn: false,
  skyCloudsAltitude: 1000,
  ...CLOUDS_3D_DEFAULTS,
  // 8x (the slider's max) so the bottom and sky cloud decks read as big,
  // soft shapes from the first start.
  bottomCloudsScale: 8,
  skyCloudsScale: 8,
  cloudFadeSpeed: 3,
  ...SKY_PUFFS_DEFAULTS,
  swayAmp: 0,
  swaySpeed: 0.15,
  swayBias: 0,
  // Default on: dragging/dialing SVAJ RIKTNING also steers VÅGRIKTNING to
  // match, so the waves read as the cause of the sway instead of two
  // independently-aimed controls.
  syncWaveWithSway: true,
  // SURGE off by default (0 amplitude) so it's an opt-in current on top of
  // the existing HEAVE-locked SVAJ, not a replacement for it.
  surgeAmp: 0,
  surgeSpeed: 0.2,
  surgeRotationMode: "cw",
  surgeRotationSpeed: 2,
  ...WIND_DEFAULTS,
  ...OPEN_DRIFT_DEFAULTS,
  ...STREAMIFY_DEFAULTS,
  ...AIR_RESISTANCE_DEFAULTS,
  ...PLAYER_V2_DEFAULTS,
  ...CAMERA_VIEWS_DEFAULTS,
  ...BACKDROP_3D_DEFAULTS,
  ...SCENE_TRANSFORM_DEFAULTS,
  ...COLLISION_DEFAULTS,
  ...WHIRLPOOL_CLEAR_DEFAULTS,
  ...SCENE_MAP_DEFAULTS,
  ...ROAMING_DEFAULTS,
  ...GAMEPAD_DEFAULTS,
  ...VOICE_DEFAULTS,
  ...PIP_DEFAULTS,
  ...THEREMIN_DEFAULTS,
  ...SYNTH_DEFAULTS,
  ...CHORDS_DEFAULTS,
  ...HUM_DEFAULTS,
  ...BODYMIN_DEFAULTS,
  // On by default, generous enough (20km horizontally, 3km up/down) that
  // normal float-mode swimming near origin never brushes it — mainly meant
  // to be discovered by flying far in NOCLIP. worldBoundaryYExtend on means
  // the y edge is masked by extra cloud layers (see EXTEND_CLOUD_LAYER_*)
  // rather than an abrupt wrap.
  worldBoundaryOn: true,
  worldBoundarySize: 20000,
  worldBoundaryHeight: 3000,
  worldBoundaryYExtend: false,
  // Water plane spans the whole world x 1.25 by default; off = clipped to
  // RUMSSTORLEK (surfaceArea), kept as a performance option.
  waterFullWorld: true,
  liveMode: false,
  sceneId: "Strandpark2",
  spawnLocationId: "spawn",
  envId: "sky",
  envEra: "present",
  envTime: "day",
  timeTravelBaseMs: null,
  timeTravelSetAtMs: null,
  timeSeasonalSync: false,
  clockOn: true,
  surfaceId: null,
  reflStrength: 1,
  bottomColor: "#8a7550",
  sphereMaterial: false,
  sphereStrength: 0.7,
  // MOLNYTA: the water surface shaded as soft sunlit clouds instead of water
  // (the waves keep moving it). Off by default.
  waterCloudsOn: false,
  raytracedMaterial: false,
  raytracedStrength: 1,
  trochoid: 0,
  heaveSkew: 0,
  // Off by default: swaps the flat sine-noise "fake" caustic for a real
  // Snell's-law refraction + ray-density caustic driven by the actual FFT
  // wave field (see uCausticsOn in the ocean/floor shaders), and lets the
  // water body's color reveal the true seafloor tint at shallow refraction
  // angles instead of the fixed deep/shallow gradient. Costs extra
  // per-fragment cos() evaluations, so it stays opt-in.
  causticsOn: false,
  // Off by default: a full-screen post-process lens effect (red/blue channels
  // sampled offset radially from center, growing toward the edges) — see
  // CHROMATIC_ABERRATION_SHADER above. chromaticAberrationAmount is the
  // dial's 0..1 value (shown as a %), independent of whether the effect is on.
  chromaticAberrationOn: false,
  chromaticAberrationAmount: 0.3,
  // BÄTTRE LJUS: on by default — loaded scenes get image-based lighting from
  // the current sky/environment (so the sun and sky actually reflect in
  // glTF materials) and the environment skybox reflects in the water. See
  // the env-lighting block in the animate() loop. lightingReflStrength
  // scales both reflections.
  betterLightingOn: true,
  lightingReflStrength: 1,
  // SKUGGOR: real sun shadow maps on the loaded scene. On by default; turn
  // off (or use LOW GRAPHICS MODE) to skip the shadow pass entirely on
  // low-end devices — this also drops the RAYTRACED material's swimmer
  // shadow.
  shadowsOn: true,
  ...RETRO_DEFAULTS,
  ...ANALOG_TV_DEFAULTS,
  // VATTENGLÖD: emissive glow from the water body. With
  // waterGlowEveningOnly it fades in as the sun sets and is gone at noon.
  waterGlowOn: false,
  waterGlowColor: "#38d6ff",
  waterGlowStrength: 0.6,
  waterGlowEveningOnly: true,
  ...DAY_NIGHT_DEFAULTS,
  skyLook: SKY_LOOK_DEFAULTS,
  ...SNOW_DEFAULTS,
  ...RAIN_DEFAULTS,
  ...FIREWORKS_DEFAULTS,
  ...CONFETTI_DEFAULTS,
  ...NEON_DEFAULTS,
  ...AURORA_DEFAULTS,
  ...SWIMMER_DEFAULTS,
  ...FLY_DEFAULTS,
  ...BODYFLIGHT_DEFAULTS,
  ...SWING_DEFAULTS,
  ...TORNADO_DEFAULTS,
  ...RIDE_DEFAULTS,
  ...UNDERWATER_FOG_DEFAULTS,
  ...WAVE_SHAPE_DEFAULTS,
  cameraMode: "float",
  // Interval session off by default; a 30s FRI/GUNGA alternation running
  // forever once turned on, until switched to a fixed number of intervals.
  intervalSessionOn: false,
  intervalDuration: 30,
  intervalSessionType: "infinite",
  intervalCount: 6,
  intervalShowStats: true,
  intervalIncludeFloat: true,
  intervalIncludeSwing: true,
  surfaceArea: 1000,
  ...TORUS_RINGS_DEFAULTS,
};
// One-shot marker for the bath-ring size bump (torusScale default 1 -> 3):
// a save still sitting on the old 1x default is tripled once, then this key
// is set so a later deliberate choice of 1x is left alone.
const TORUS_SCALE_MIGRATION_KEY = "aquafulness:torusScaleV3";
// Same idea for torusCellSize/torusVerticalSpacing turning from center
// distances into edge-to-edge gaps: a save still on the old center-distance
// defaults (6 / 1.4) moves to the new gap defaults once.
const TORUS_GAPS_MIGRATION_KEY = "aquafulness:torusGapsV1";
function loadSettings(): Persisted {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed: Record<string, unknown> = JSON.parse(raw);
    if (!window.localStorage.getItem(TORUS_SCALE_MIGRATION_KEY)) {
      if (parsed.torusScale === 1) parsed.torusScale = 3;
      window.localStorage.setItem(TORUS_SCALE_MIGRATION_KEY, "1");
    }
    if (!window.localStorage.getItem(TORUS_GAPS_MIGRATION_KEY)) {
      if (parsed.torusCellSize === 6) parsed.torusCellSize = 2;
      if (parsed.torusVerticalSpacing === 1.4) parsed.torusVerticalSpacing = 1;
      window.localStorage.setItem(TORUS_GAPS_MIGRATION_KEY, "1");
    }
    // Migrate settings saved before TORNADO/WHIRLPOOL were merged into one
    // shared toggle: the old standalone "whirlpool" camera mode no longer
    // exists, so fall back to "swing" — the mode the merged water-whirlpool
    // visual now lives in. Old swingTornadoOn/noclipTornadoOn carry over
    // into the new shared tornadoOn (plus whichever one of them was on's own
    // radius/speed/direction) as long as a newer save hasn't already set
    // tornadoOn itself.
    if (parsed.cameraMode === "whirlpool") parsed.cameraMode = "swing";
    if (parsed.tornadoOn === undefined) {
      const legacySrc = parsed.swingTornadoOn
        ? "swingTornado"
        : parsed.noclipTornadoOn
          ? "noclipTornado"
          : null;
      if (legacySrc) {
        parsed.tornadoOn = true;
        if (typeof parsed[`${legacySrc}Radius`] === "number")
          parsed.tornadoRadius = parsed[`${legacySrc}Radius`];
        if (typeof parsed[`${legacySrc}Speed`] === "number")
          parsed.tornadoSpeed = parsed[`${legacySrc}Speed`];
        if (parsed[`${legacySrc}Direction`])
          parsed.tornadoDirection = parsed[`${legacySrc}Direction`];
      }
    }
    parsed.customWaterTypes = sanitizeCustomWaterTypes(parsed.customWaterTypes);
    const savedWaterColorIdx =
      typeof parsed.waterColorIdx === "number" && Number.isFinite(parsed.waterColorIdx)
        ? Math.trunc(parsed.waterColorIdx)
        : DEFAULTS.waterColorIdx;
    parsed.waterColorIdx = Math.max(
      0,
      Math.min(WATER_COLORS.length + parsed.customWaterTypes.length - 1, savedWaterColorIdx),
    );
    return { ...DEFAULTS, ...(parsed as Partial<Persisted>) };
  } catch {
    return DEFAULTS;
  }
}

// The camera's free-roam position (x/z) and look direction (yaw/pitch) are
// autosaved continuously, separately from the dial settings above, so a
// "restore" action can jump back to wherever the camera was left without
// requiring that value to feed into the physics loop on every reload.
export const CAMERA_STORAGE_KEY = "aquafulness:camera:v1";
// y is only meaningful (and only saved) in noclip mode, where there is no
// wave-surface spring to re-derive a height from — optional so old saves
// without it still parse.
export type CameraPose = { x: number; z: number; yaw: number; pitch: number; y?: number };
function loadCameraPose(): CameraPose | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CAMERA_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (
      typeof p.x !== "number" ||
      typeof p.z !== "number" ||
      typeof p.yaw !== "number" ||
      typeof p.pitch !== "number"
    )
      return null;
    return p;
  } catch {
    return null;
  }
}
function saveCameraPose(pose: CameraPose) {
  try {
    window.localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(pose));
  } catch {
    /* quota or privacy mode — ignore */
  }
}

// Splash screen's "Start bath" button: encodes whatever settings/camera pose
// are already autosaved in localStorage (or the app's defaults, for a
// first-time visitor) into the same bath-link payload shape as DELA
// BADLÄNK inside the app itself (see buildBathLink further down) — so
// tapping it opens straight into "the bath as it was left" via the
// /bathing/$payload/bathe route (skipping the shared-link preview), without ever mounting the full WebGL scene on
// the splash screen. Camera pose is only included when a full x/y/z pose
// (noclip mode) was saved — isValidBathPayload requires `y` once `c` is
// present at all, and most saved poses only carry x/z/yaw/pitch.
// `settingsOverride` lets a caller start the bath in a particular state
// (e.g. the splash screen's "Watercraft" shortcut forcing cameraMode to
// "watercraft") without writing that override back to the visitor's saved
// settings — it's applied to the encoded payload only, after the real
// autosaved settings are read.
async function buildCurrentBathPayload(
  settingsOverride?: Partial<Record<string, unknown>>,
): Promise<string> {
  const payload: BathPayload = {
    v: 1,
    s: {
      ...(pickFields(loadSettings(), PRESET_ALL_FIELDS) as Record<string, unknown>),
      ...settingsOverride,
    },
  };
  // A first-time visitor (nothing saved yet) gets the default Strandpark
  // start pose — without it the bathe route seeds STORAGE_KEY with no pose,
  // which no longer counts as a first start and lands at the origin.
  const pose =
    loadCameraPose() ??
    (typeof window !== "undefined" && !window.localStorage.getItem(STORAGE_KEY)
      ? FIRST_START_POSE
      : null);
  if (pose && typeof pose.y === "number") {
    payload.c = { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch };
  }
  return encodeStateToBase62(payload);
}

// The very first screen a visitor sees: brand mark, a "Start bath" button
// that carries them into /bathing/$payload/bathe with today's settings already
// encoded in the URL, and a link to /about — all in front of a slow,
// looping meshed-gradient background (see .aq-splash-blob in styles.css).
// Deliberately has no dependency on the ocean scene below, so it stays
// instant to paint even before Three.js has loaded.
function SplashScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [buildNow, setBuildNow] = useState(() => Date.now());
  const [showFullBuildDate, setShowFullBuildDate] = useState(false);
  // Editions without FARKOST (e.g. Aquafulness, core/apps/skus.ts) skip the
  // watercraft quick start.
  const watercraftOn = useAppEnabled(appFlags, "watercraft");
  // Aspect reset on the splash: shown while a view aspect / overlay layout
  // other than the defaults is saved, so a ratio that pushed the settings
  // button out of reach can be undone before entering the bath. Read in an
  // effect since the splash is server-rendered.
  const [aspectResetState, setAspectResetState] = useState<"hidden" | "offer" | "done">("hidden");
  useEffect(() => {
    if (loadViewAspect() !== "screen" || loadViewUiMode() !== "follow") {
      setAspectResetState("offer");
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setBuildNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const startBath = async (settingsOverride?: Partial<Record<string, unknown>>) => {
    if (starting) return;
    setStarting(true);
    try {
      const payload = await buildCurrentBathPayload(settingsOverride);
      // Straight into the simulation — the /bathing/$payload preview page
      // (title/description + "Bathe" button) is for shared links; someone
      // who just tapped "Start bath" here has already made that choice.
      await navigate({ to: "/bathing/$payload/bathe", params: { payload } });
    } catch {
      setStarting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center overflow-hidden bg-[#dff3ef]">
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-b from-[#eafff2] via-[#d9f5ee] to-[#eaf6ff]" />
        <div className="aq-splash-blob aq-splash-blob--1" />
        <div className="aq-splash-blob aq-splash-blob--2" />
        <div className="aq-splash-blob aq-splash-blob--3" />
        <div className="aq-splash-blob aq-splash-blob--4" />
      </div>

      <div className="relative z-10 flex flex-col items-center gap-6 px-6 pt-[calc(env(safe-area-inset-top,0px)+4rem)] text-center">
        <img
          src={appIconUrl}
          alt={t("splash.logoAlt")}
          className="h-20 w-20 drop-shadow-[0_6px_20px_rgba(11,61,92,0.25)]"
        />

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => void startBath()}
            disabled={starting}
            className="min-w-[220px] cursor-pointer rounded-full bg-[#0b3d5c] px-8 py-3.5 text-sm font-semibold tracking-[0.08em] text-white shadow-lg shadow-[#0b3d5c]/30 transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-default disabled:opacity-70"
          >
            {starting ? t("splash.starting") : t("splash.startBath")}
          </button>

          {/* Quick-start straight into the raft: same bath, cameraMode
              forced to "watercraft" for this one launch (not written back to
              the visitor's saved settings — see settingsOverride above). */}
          {watercraftOn && (
            <button
              type="button"
              onClick={() => void startBath({ cameraMode: "watercraft" })}
              disabled={starting}
              className="min-w-[220px] cursor-pointer rounded-full border border-[#0b3d5c]/25 bg-white/40 px-8 py-3 text-sm font-medium tracking-[0.08em] text-[#0b3d5c] backdrop-blur-sm transition-colors hover:bg-white/60 disabled:cursor-default disabled:opacity-70"
            >
              Watercraft (build mode)
            </button>
          )}

          <Link
            to="/about"
            className="min-w-[220px] rounded-full border border-[#0b3d5c]/25 bg-white/40 px-8 py-3 text-sm font-medium tracking-[0.08em] text-[#0b3d5c] backdrop-blur-sm transition-colors hover:bg-white/60"
          >
            {t("about.navLabel")}
          </Link>

          {aspectResetState !== "hidden" && (
            <button
              type="button"
              data-splash-aspect-reset=""
              onClick={() => {
                clearStoredViewAspect();
                setAspectResetState("done");
              }}
              disabled={aspectResetState === "done"}
              title={t("theme.aspectResetHint")}
              className="min-w-[220px] cursor-pointer rounded-full border border-[#0b3d5c]/25 bg-white/40 px-8 py-3 text-sm font-medium tracking-[0.08em] text-[#0b3d5c] backdrop-blur-sm transition-colors hover:bg-white/60 disabled:cursor-default disabled:opacity-70"
            >
              {aspectResetState === "done" ? t("theme.aspectResetDone") : t("theme.aspectReset")}
            </button>
          )}
        </div>
      </div>

      <div className="relative z-10 mt-auto pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] text-center text-xs text-[#0b3d5c]/70">
        <div className="mb-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <button
            type="button"
            title={`Copy build number ${__BUILD_INFO__.buildNumber}`}
            onClick={() =>
              void navigator.clipboard?.writeText(__BUILD_INFO__.buildNumber).catch(() => {})
            }
            className="cursor-pointer underline decoration-dotted underline-offset-2"
          >
            Build #{__BUILD_INFO__.buildNumber}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            title={`Copy commit ${__BUILD_INFO__.commit}`}
            onClick={() =>
              void navigator.clipboard?.writeText(__BUILD_INFO__.commit).catch(() => {})
            }
            className="cursor-pointer underline decoration-dotted underline-offset-2"
          >
            Commit {__BUILD_INFO__.commit.slice(0, 7)}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            title={showFullBuildDate ? "Show relative build age" : "Show full build date and time"}
            onClick={() => setShowFullBuildDate((showFull) => !showFull)}
            className="cursor-pointer underline decoration-dotted underline-offset-2"
          >
            <time dateTime={__BUILD_INFO__.builtAt} suppressHydrationWarning>
              {showFullBuildDate
                ? new Date(__BUILD_INFO__.builtAt).toLocaleString()
                : `Built ${formatBuildAge(__BUILD_INFO__.builtAt, buildNow)}`}
            </time>
          </button>
        </div>
        {t("splash.copyright", {
          year: new Date().getFullYear(),
          name: t("about.sections.trader.name"),
        })}
      </div>
    </div>
  );
}

// SKUGGOR: largest half-width (scene units) the sun's shadow camera is
// fitted to. A loaded scene smaller than this gets one shadow box around
// the whole model; a bigger one gets a box this size following the camera,
// so a single 2048² shadow map stays sharp where the player actually is.
const SHADOW_MAX_HALF_SIZE = 150;

// Full-screen post-process pass for KROMATISK ABERRATION: samples the red and
// blue channels offset radially from frame center (green stays put), the
// offset growing linearly with distance from center so it reads as a lens
// effect concentrated at the edges rather than a uniform screen-wide smear.
// uAmount is the red/blue offset (in UV units) at the frame's corner;
// scaled from the 0..1 dial value in the render loop below.
const CHROMATIC_ABERRATION_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAmount: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec2 toCenter = vUv - 0.5;
      vec2 dir = toCenter / (length(toCenter) + 1e-6);
      vec2 offset = dir * length(toCenter) * uAmount;
      float r = texture2D(tDiffuse, vUv - offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + offset).b;
      float a = texture2D(tDiffuse, vUv).a;
      gl_FragColor = vec4(r, g, b, a);
    }
  `,
};

// Exported so routes/bathing.$payload.tsx can render the exact same app
// after seeding its localStorage-backed settings/camera pose from a decoded
// shared "bathing" link.
function ViewUiLayer({ mode, children }: { mode: ViewUiMode; children: ReactNode }) {
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  if (mode === "independent" && portalReady) {
    return createPortal(
      <div data-view-ui-root="" className="pointer-events-none fixed inset-0 z-10">
        {children}
      </div>,
      document.body,
    );
  }

  return <>{children}</>;
}

export function Aquafulness() {
  const { t, i18n } = useTranslation();
  const online = useOnlineStatus();
  const mountRef = useRef<HTMLDivElement>(null);
  // True only on the very first start: nothing has been saved yet, so the
  // app opens in the default "Strandpark" state including its camera pose.
  const isFirstStart = useRef(
    typeof window !== "undefined" &&
      (() => {
        try {
          return (
            !window.localStorage.getItem(STORAGE_KEY) &&
            !window.localStorage.getItem(CAMERA_STORAGE_KEY)
          );
        } catch {
          return false;
        }
      })(),
  ).current;
  const initial = useRef<Persisted>(loadSettings()).current;
  const [viewAspect, setViewAspect] = useState<ViewAspect>(loadViewAspect);
  const [viewUiMode, setViewUiMode] = useState<ViewUiMode>(loadViewUiMode);
  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_ASPECT_STORAGE_KEY, viewAspect);
    } catch {
      // The preference remains active for this session when storage is unavailable.
    }
  }, [viewAspect]);
  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_UI_MODE_STORAGE_KEY, viewUiMode);
    } catch {
      // The preference remains active for this session when storage is unavailable.
    }
  }, [viewUiMode]);
  // Resets only the view aspect + overlay layout (nothing else), reachable
  // from settings, the floating button shown while a ratio is set, the
  // Ctrl/Cmd+Shift+0 shortcut, and `?resetAspect` on the URL.
  const resetViewAspect = useCallback(() => {
    clearStoredViewAspect();
    setViewAspect("screen");
    setViewUiMode("follow");
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isViewAspectResetShortcut(e)) return;
      e.preventDefault();
      resetViewAspect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetViewAspect]);
  // HIMMELSLJUS lives in its own store (lib/skyLook.ts) so its settings UI
  // and the render loop stay self-contained; it is seeded from the saved
  // settings here (bath links and state files land there too) and saved
  // back with them below.
  useState(() => initSkyLook(initial.skyLook));
  const skyLook = useSkyLook();
  // Autosaved free-roam camera pose (see CAMERA_STORAGE_KEY below) — read
  // once at mount so a reload resumes from wherever the camera was left,
  // instead of always snapping back to the origin looking forward.
  const initialCameraPose = useRef<CameraPose | null>(
    loadCameraPose() ?? (isFirstStart ? FIRST_START_POSE : null),
  ).current;
  const [waveAmp, setWaveAmp] = useState(initial.waveAmp);
  const [timeOfDay, setTimeOfDay] = useState(initial.timeOfDay);
  const [waveSpeed, setWaveSpeed] = useState(initial.waveSpeed);
  const [waveFreq, setWaveFreq] = useState(initial.waveFreq);
  const [waveTravel, setWaveTravel] = useState(initial.waveTravel);
  const [bobSpeed, setBobSpeed] = useState(initial.bobSpeed);
  const [buoyAmp, setBuoyAmp] = useState(initial.buoyAmp);
  const [heightOffset, setHeightOffset] = useState(initial.heightOffset);
  const [submergeAmp, setSubmergeAmp] = useState(initial.submergeAmp);
  const [floatLift, setFloatLift] = useState(initial.floatLift);
  const [waveAnticipation, setWaveAnticipation] = useState(initial.waveAnticipation);
  const [camOffX, setCamOffX] = useState(initial.camOffX);
  const [camOffY, setCamOffY] = useState(initial.camOffY);
  const [camOffZ, setCamOffZ] = useState(initial.camOffZ);
  // Live joystick vector (visual state) — kept in state so the thumb renders.
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [audioOn, setAudioOn] = useState(initial.audioOn);
  const [audioVol, setAudioVol] = useState(initial.audioVol);
  const [audioSyncSpeed, setAudioSyncSpeed] = useState(initial.audioSyncSpeed);
  const [audioSpatial, setAudioSpatial] = useState(initial.audioSpatial);
  const [waterSoundIdx, setWaterSoundIdx] = useState(initial.waterSoundIdx);
  const [waterColorIdx, setWaterColorIdx] = useState(initial.waterColorIdx);
  const [customWaterTypes, setCustomWaterTypes] = useState(initial.customWaterTypes);
  const [waterOpacity, setWaterOpacity] = useState(initial.waterOpacity);
  const [waterMaterialTintColor, setWaterMaterialTintColor] = useState(
    initial.waterMaterialTintColor,
  );
  const [waterMaterialTintOpacity, setWaterMaterialTintOpacity] = useState(
    initial.waterMaterialTintOpacity,
  );
  const [waterColorAlpha, setWaterColorAlpha] = useState(initial.waterColorAlpha);
  const [waveBgCustomColor, setWaveBgCustomColor] = useState(initial.waveBgCustomColor);
  const [waveBgOpacity, setWaveBgOpacity] = useState(initial.waveBgOpacity);
  const [foamAmount, setFoamAmount] = useState(initial.foamAmount);
  const [foamCoverage, setFoamCoverage] = useState(initial.foamCoverage);
  const [foamScale, setFoamScale] = useState(initial.foamScale);
  const [foamColor, setFoamColor] = useState(initial.foamColor);
  const [detailWaves, setDetailWaves] = useState(initial.detailWaves);
  const [detailScale, setDetailScale] = useState(initial.detailScale);
  const [waterHue, setWaterHue] = useState(initial.waterHue);
  const [waterSat, setWaterSat] = useState(initial.waterSat);
  const [waterBright, setWaterBright] = useState(initial.waterBright);
  const [surfBright, setSurfBright] = useState(initial.surfBright);
  const [surfSat, setSurfSat] = useState(initial.surfSat);
  const [turbidity, setTurbidity] = useState(initial.turbidity);
  const [bottomIdx, setBottomIdx] = useState(initial.bottomIdx);
  const [leanEnabled, setLeanEnabled] = useState(initial.leanEnabled);
  const [gogglesOn, setGogglesOn] = useState(initial.gogglesOn);
  const [gogglesBlur, setGogglesBlur] = useState(initial.gogglesBlur);
  const [gogglesLoop, setGogglesLoop] = useState(initial.gogglesLoop);
  const [gogglesIntensity, setGogglesIntensity] = useState(initial.gogglesIntensity);
  const [gogglesFpsCap, setGogglesFpsCap] = useState(initial.gogglesFpsCap);
  const hood = useAppSettings(HOOD_DEFAULTS, initial, {
    hoodExtraLayers: sanitizeHoodLayers,
    hoodLayer1Details: sanitizeHoodLayerDetails,
  });
  const {
    hoodOn,
    hoodLayer1Details,
    hoodHeight,
    hoodOpening,
    hoodColor,
    hoodMetallic,
    hoodMotion,
    hoodLowerOn,
    hoodLowerHeight,
    hoodZipperOn,
    hoodWaterOn,
    hoodWaterLevel,
    hoodOpeningWidth,
    hoodDrop,
    hoodWeight,
    hoodWrinkles,
    hoodDarkness,
    hoodRoundness,
    hoodStyle,
    hoodPuffSize,
    hoodPuffHeight,
    hoodCuffOn,
    hoodCuffHeight,
    hoodCuffSize,
    hoodDripAmount,
    hoodDripGrow,
    hoodReal3d,
    hoodMeshResolution,
    hoodSeparate,
    hoodWaterTint,
    hoodDripping,
    hoodPullBack,
    hoodNeckBack,
    hoodLengthOn,
    hoodLength,
    hoodPuff3d,
    hoodLayer1On,
    hoodFloatThreshold,
    hoodRotateHead,
    hoodSuitColor,
    hoodSuitLeg,
    hoodClothesBuoyancy,
    hoodZipperOpen,
    hoodFloating,
    hoodTopPart,
    hoodCollarUp,
    hoodViewShadow,
    hoodCuffCustom,
    hoodCuffColor,
    hoodCuffMetallic,
    hoodCuffMaterial,
    hoodHanging,
    hoodWaterCalm,
    hoodCuffTop,
    hoodZipperFixed,
    hoodZipperPullOut,
    hoodReflectLight,
    hoodPuffThickness,
    hoodPuffInflate,
    hoodExtraLayers,
  } = hood.values;
  const {
    hoodOn: setHoodOn,
    hoodLayer1Details: setHoodLayer1Details,
    hoodHeight: setHoodHeight,
    hoodOpening: setHoodOpening,
    hoodColor: setHoodColor,
    hoodMetallic: setHoodMetallic,
    hoodMotion: setHoodMotion,
    hoodLowerOn: setHoodLowerOn,
    hoodLowerHeight: setHoodLowerHeight,
    hoodZipperOn: setHoodZipperOn,
    hoodWaterOn: setHoodWaterOn,
    hoodWaterLevel: setHoodWaterLevel,
    hoodOpeningWidth: setHoodOpeningWidth,
    hoodDrop: setHoodDrop,
    hoodWeight: setHoodWeight,
    hoodWrinkles: setHoodWrinkles,
    hoodDarkness: setHoodDarkness,
    hoodRoundness: setHoodRoundness,
    hoodStyle: setHoodStyle,
    hoodPuffSize: setHoodPuffSize,
    hoodPuffHeight: setHoodPuffHeight,
    hoodCuffOn: setHoodCuffOn,
    hoodCuffHeight: setHoodCuffHeight,
    hoodCuffSize: setHoodCuffSize,
    hoodDripAmount: setHoodDripAmount,
    hoodDripGrow: setHoodDripGrow,
    hoodReal3d: setHoodReal3d,
    hoodMeshResolution: setHoodMeshResolution,
    hoodSeparate: setHoodSeparate,
    hoodWaterTint: setHoodWaterTint,
    hoodDripping: setHoodDripping,
    hoodPullBack: setHoodPullBack,
    hoodNeckBack: setHoodNeckBack,
    hoodLengthOn: setHoodLengthOn,
    hoodLength: setHoodLength,
    hoodPuff3d: setHoodPuff3d,
    hoodLayer1On: setHoodLayer1On,
    hoodFloatThreshold: setHoodFloatThreshold,
    hoodRotateHead: setHoodRotateHead,
    hoodSuitColor: setHoodSuitColor,
    hoodSuitLeg: setHoodSuitLeg,
    hoodClothesBuoyancy: setHoodClothesBuoyancy,
    hoodZipperOpen: setHoodZipperOpen,
    hoodFloating: setHoodFloating,
    hoodTopPart: setHoodTopPart,
    hoodCollarUp: setHoodCollarUp,
    hoodViewShadow: setHoodViewShadow,
    hoodCuffCustom: setHoodCuffCustom,
    hoodCuffColor: setHoodCuffColor,
    hoodCuffMetallic: setHoodCuffMetallic,
    hoodCuffMaterial: setHoodCuffMaterial,
    hoodHanging: setHoodHanging,
    hoodWaterCalm: setHoodWaterCalm,
    hoodCuffTop: setHoodCuffTop,
    hoodZipperFixed: setHoodZipperFixed,
    hoodZipperPullOut: setHoodZipperPullOut,
    hoodReflectLight: setHoodReflectLight,
    hoodPuffThickness: setHoodPuffThickness,
    hoodPuffInflate: setHoodPuffInflate,
    hoodExtraLayers: setHoodExtraLayers,
  } = hood.setters;
  const { reset: resetHood, patch: patchHood } = hood;
  const [targetFps, setTargetFps] = useState(initial.targetFps);
  const [resolutionScale, setResolutionScale] = useState(initial.resolutionScale);
  const [lowGraphicsMode, setLowGraphicsMode] = useState(initial.lowGraphicsMode);
  const [regularWaves, setRegularWaves] = useState(initial.regularWaves);
  // Realistic (JONSWAP/FFT-ocean) waveform — see src/lib/ocean/fftOceanSpectrum.ts.
  const [realisticWaves, setRealisticWaves] = useState(initial.realisticWaves);
  // SLUMPA VÅGOR: off (default) seeds both FFT generators below so the
  // component set — and the exact wave shape/heave rhythm — is the same
  // every load; on draws real Math.random() for a fresh shape each load.
  // Read once from `initial` (not the reactive state below) since the
  // component sets are themselves only ever generated once per mount.
  const [randomizeWaves, setRandomizeWaves] = useState(initial.randomizeWaves);
  // Fixed set of spectrum-sampled wave components, generated once per mount
  // and shared by the vertex shader (uFftWave/uFftPhase uniforms) and the
  // camera's wave-following physics (waveHeight()'s realistic branch).
  const fftWaveComponents = useRef<OceanWaveComponent[]>(
    generateOceanWaveComponents(
      initial.randomizeWaves ? Math.random : createSeededRandom(FFT_WAVE_SEED),
    ),
  ).current;
  // DÖENDE VÅG (dying wave) — a long, decaying-swell overlay that blends in
  // on top of whichever base waveform is active, the same way REALISTISKA
  // VÅGOR blends over VÅGFORM. Own dedicated height/speed dials (dyingWaveAmp/
  // dyingWaveSpeed) and own fixed component set — see
  // src/lib/ocean/fftOceanSpectrum.ts's generateDyingWaveComponents().
  const [dyingWave, setDyingWave] = useState(initial.dyingWave);
  const [dyingWaveAmp, setDyingWaveAmp] = useState(initial.dyingWaveAmp);
  const [dyingWaveSpeed, setDyingWaveSpeed] = useState(initial.dyingWaveSpeed);
  const [swellAmp, setSwellAmp] = useState(initial.swellAmp);
  const [swellSpeed, setSwellSpeed] = useState(initial.swellSpeed);
  const dyingWaveComponents = useRef<OceanWaveComponent[]>(
    generateDyingWaveComponents(
      initial.randomizeWaves ? Math.random : createSeededRandom(DYING_WAVE_SEED),
    ),
  ).current;
  const [wavePreset, setWavePreset] = useState<WavePresetName>(initial.wavePreset);
  const [regularCross, setRegularCross] = useState(initial.regularCross);
  const [standingWaves, setStandingWaves] = useState(initial.standingWaves);
  const [sloshWaves, setSloshWaves] = useState(initial.sloshWaves);
  const [regularPeriod, setRegularPeriod] = useState(initial.regularPeriod);
  const [wavePeak, setWavePeak] = useState(initial.wavePeak);
  const [waveHighQuality, setWaveHighQuality] = useState(initial.waveHighQuality);
  const [backdropIdx, setBackdropIdx] = useState(initial.backdropIdx);
  const [wakeLock, setWakeLock] = useState(initial.wakeLock);
  // Rotation stick (yaw / pitch look) and wave-follow stick.
  const [camFov, setCamFov] = useState(initial.camFov);
  const [camNear, setCamNear] = useState(initial.camNear);
  const [camFar, setCamFar] = useState(initial.camFar);
  const [waveDir, setWaveDir] = useState(initial.waveDir);
  const [floorDepth, setFloorDepth] = useState(initial.floorDepth);
  const [floorTexture, setFloorTexture] = useState(initial.floorTexture);
  const [floorLighting, setFloorLighting] = useState(initial.floorLighting);
  const [floorCloudsAnimated, setFloorCloudsAnimated] = useState(initial.floorCloudsAnimated);
  const [depthSineOn, setDepthSineOn] = useState(initial.depthSineOn);
  const [depthSineAmp, setDepthSineAmp] = useState(initial.depthSineAmp);
  const [depthSineFreq, setDepthSineFreq] = useState(initial.depthSineFreq);
  const [depthSineSpeed, setDepthSineSpeed] = useState(initial.depthSineSpeed);
  const [depthSineInterval, setDepthSineInterval] = useState(initial.depthSineInterval);
  const [depthSinePeak, setDepthSinePeak] = useState(initial.depthSinePeak);
  const [depthSineWaveform, setDepthSineWaveform] = useState<DepthSineWaveform>(
    initial.depthSineWaveform,
  );
  const [depthDriftSpeed, setDepthDriftSpeed] = useState(initial.depthDriftSpeed);
  // TORNADO TO CENTER: the HUD dial that carries the bather in toward
  // (positive) or out from (negative) the whirlpool's center while TORNADO
  // is on, as a fraction of NAV's full speed. NAV and STRÖM move the whole
  // whirlpool instead. A live control like the sticks, so not persisted.
  const [tornadoRadialSpeed, setTornadoRadialSpeed] = useState(0);
  const [tornadoLiveDistance, setTornadoLiveDistance] = useState(initial.tornadoRadius);
  const [depthDriftSineOn, setDepthDriftSineOn] = useState(initial.depthDriftSineOn);
  const [depthDriftSineAmp, setDepthDriftSineAmp] = useState(initial.depthDriftSineAmp);
  const [depthDriftSineSpeed, setDepthDriftSineSpeed] = useState(initial.depthDriftSineSpeed);
  const [depthDriftSinePhase, setDepthDriftSinePhase] = useState(initial.depthDriftSinePhase);
  const [hideWater, setHideWater] = useState(initial.hideWater);
  const [midCloudsOn, setMidCloudsOn] = useState(initial.midCloudsOn);
  const [midCloudsHeight, setMidCloudsHeight] = useState(initial.midCloudsHeight);
  const [skyCloudsOn, setSkyCloudsOn] = useState(initial.skyCloudsOn);
  // Meters above the surface; only a non-finite saved value falls back to
  // the default.
  const [skyCloudsAltitude, setSkyCloudsAltitude] = useState(() => {
    const v = initial.skyCloudsAltitude;
    if (!Number.isFinite(v)) return DEFAULTS.skyCloudsAltitude;
    // Not clamped to the slider's range: a typed-in override is kept.
    return v;
  });
  const clouds3d = useAppSettings(CLOUDS_3D_DEFAULTS, initial, {
    bottomClouds3dStyle: (v) => sanitizeCloudStyle(v),
    midClouds3dStyle: (v) => sanitizeCloudStyle(v),
    skyClouds3dStyle: (v) => sanitizeCloudStyle(v),
    extendClouds3dStyle: (v) => sanitizeCloudStyle(v),
    clouds3dLayers: sanitizeCustomCloudLayers,
  });
  const { bottomClouds3d, midClouds3d, skyClouds3d } = clouds3d.values;
  const {
    bottomClouds3d: setBottomClouds3d,
    midClouds3d: setMidClouds3d,
    skyClouds3d: setSkyClouds3d,
  } = clouds3d.setters;
  const { reset: resetClouds3d, patch: patchClouds3d } = clouds3d;
  const clampCloudScale = (v: number, fallback: number) =>
    Number.isFinite(v) ? Math.max(0.01, v) : fallback;
  const [bottomCloudsScale, setBottomCloudsScale] = useState(() =>
    clampCloudScale(initial.bottomCloudsScale, DEFAULTS.bottomCloudsScale),
  );
  const [skyCloudsScale, setSkyCloudsScale] = useState(() =>
    clampCloudScale(initial.skyCloudsScale, DEFAULTS.skyCloudsScale),
  );
  const [cloudFadeSpeed, setCloudFadeSpeed] = useState(initial.cloudFadeSpeed);
  const skyPuffs = useAppSettings(SKY_PUFFS_DEFAULTS, initial);
  const { skyPuffsOn, skyPuffsCount, skyPuffsSize, skyPuffsFreq, skyPuffsOpacity } =
    skyPuffs.values;
  const {
    skyPuffsOn: setSkyPuffsOn,
    skyPuffsCount: setSkyPuffsCount,
    skyPuffsSize: setSkyPuffsSize,
    skyPuffsFreq: setSkyPuffsFreq,
    skyPuffsOpacity: setSkyPuffsOpacity,
  } = skyPuffs.setters;
  const { reset: resetSkypuffs, patch: patchSkypuffs } = skyPuffs;
  const [swayAmp, setSwayAmp] = useState(initial.swayAmp);
  const [swaySpeed, setSwaySpeed] = useState(initial.swaySpeed);
  const [swayBias, setSwayBias] = useState(initial.swayBias);
  const [syncWaveWithSway, setSyncWaveWithSway] = useState(initial.syncWaveWithSway);
  const [surgeAmp, setSurgeAmp] = useState(initial.surgeAmp);
  const [surgeSpeed, setSurgeSpeed] = useState(initial.surgeSpeed);
  const [surgeRotationMode, setSurgeRotationMode] = useState<SurgeRotationMode>(
    initial.surgeRotationMode,
  );
  const [surgeRotationSpeed, setSurgeRotationSpeed] = useState(initial.surgeRotationSpeed);
  const [winds, setWinds] = useState<WindSource[]>(() => sanitizeWinds(initial.winds));
  const [windWavesOn, setWindWavesOn] = useState(initial.windWavesOn);
  const [windWaveStrength, setWindWaveStrength] = useState(initial.windWaveStrength);
  const [windSwayOn, setWindSwayOn] = useState(initial.windSwayOn);
  const [windSwayStrength, setWindSwayStrength] = useState(initial.windSwayStrength);
  const [windCurrentOn, setWindCurrentOn] = useState(initial.windCurrentOn);
  const [windCurrentStrength, setWindCurrentStrength] = useState(initial.windCurrentStrength);
  const [windSoundOn, setWindSoundOn] = useState(initial.windSoundOn);
  const [windSoundVolume, setWindSoundVolume] = useState(initial.windSoundVolume);
  const [windSoundSource, setWindSoundSource] = useState(initial.windSoundSource);
  const [windAltitudeAudioOn, setWindAltitudeAudioOn] = useState(initial.windAltitudeAudioOn);
  const [windUnderwaterOn, setWindUnderwaterOn] = useState(initial.windUnderwaterOn);
  const [windUnderwaterLevel, setWindUnderwaterLevel] = useState(initial.windUnderwaterLevel);
  const [windSoundSpeed, setWindSoundSpeed] = useState(initial.windSoundSpeed);
  const [windSoundPitch, setWindSoundPitch] = useState(initial.windSoundPitch);
  const [windKeepWaterSound, setWindKeepWaterSound] = useState(initial.windKeepWaterSound);
  const [windPanelOpen, setWindPanelOpen] = useState(false);
  const openDrift = useAppSettings(OPEN_DRIFT_DEFAULTS, initial);
  const collision = useAppSettings(COLLISION_DEFAULTS, initial);
  const collisionSettingsRef = useRef(collision.values);
  collisionSettingsRef.current = collision.values;
  const collisionRef = useRef<SceneCollision | null>(null);
  const whirlpoolClear = useAppSettings(WHIRLPOOL_CLEAR_DEFAULTS, initial);
  const whirlpoolClearSettingsRef = useRef(whirlpoolClear.values);
  whirlpoolClearSettingsRef.current = whirlpoolClear.values;
  // KARTA (apps/scene-map): top-down scene map with tap-to-move.
  const sceneMap = useAppSettings(SCENE_MAP_DEFAULTS, initial);
  const {
    openDriftOn,
    openDriftCurve,
    openDriftRadius,
    openDriftCycleSpeed,
    openDriftMagnitude,
    openDriftDirection,
  } = openDrift.values;
  const {
    openDriftOn: setOpenDriftOn,
    openDriftCurve: setOpenDriftCurve,
    openDriftRadius: setOpenDriftRadius,
    openDriftCycleSpeed: setOpenDriftCycleSpeed,
    openDriftMagnitude: setOpenDriftMagnitude,
    openDriftDirection: setOpenDriftDirection,
  } = openDrift.setters;
  const { reset: resetOpendrift, patch: patchOpendrift } = openDrift;
  // STRÖMMAR: scene streams and whirlpools (apps/streamify).
  const streamify = useAppSettings(STREAMIFY_DEFAULTS, initial);
  // LUFTMOTSTÅND (apps/air-resistance): optional air rush + altitude wind layers.
  const airResistance = useAppSettings(AIR_RESISTANCE_DEFAULTS, initial, {
    airResistanceLayers: sanitizeAirLayers,
  });
  const airResistanceSettingsRef = useRef(airResistance.values);
  airResistanceSettingsRef.current = airResistance.values;
  // SPELARE V2 (apps/player-v2): astral body + bathing suit + float belt +
  // swing harness, with the camera in the body's head.
  const playerV2 = useAppSettings(PLAYER_V2_DEFAULTS, initial, PLAYER_V2_NORMALIZERS);
  const playerV2SettingsRef = useRef(playerV2.values);
  playerV2SettingsRef.current = playerV2.values;
  // KAMERAVYER (apps/camera-views): views round the bather, zoom-out,
  // aperture (depth of field) and extra view windows on the main screen.
  const cameraViews = useAppSettings(CAMERA_VIEWS_DEFAULTS, initial, CAMERA_VIEWS_NORMALIZERS);
  const cameraViewsSettingsRef = useRef(cameraViews.values);
  cameraViewsSettingsRef.current = cameraViews.values;
  // 3D-BAKGRUND (apps/backdrop-3d): skybox objects stood up as 3D shapes.
  const backdrop3d = useAppSettings(BACKDROP_3D_DEFAULTS, initial);
  const backdrop3dSettingsRef = useRef(backdrop3d.values);
  backdrop3dSettingsRef.current = backdrop3d.values;
  // SCENPLACERING (apps/scene-transform): per-scene position/rotation/scale
  // overrides of the scene model, read by the scene loader below.
  const sceneTransform = useAppSettings(SCENE_TRANSFORM_DEFAULTS, initial, {
    sceneTransformOverrides: sanitizeSceneTransformOverrides,
  });
  const sceneTransformOverridesRef = useRef(sceneTransform.values.sceneTransformOverrides);
  sceneTransformOverridesRef.current = sceneTransform.values.sceneTransformOverrides;
  // ROAMING (apps/roaming): move with the Roaming app's motion broadcasts.
  const roaming = useAppSettings(ROAMING_DEFAULTS, initial, {
    roamingWaveHeightCurve: (v) => sanitizeMoveCurve(v, DEFAULT_WAVE_HEIGHT_CURVE),
    roamingWaveSpeedCurve: (v) => sanitizeMoveCurve(v, DEFAULT_WAVE_SPEED_CURVE),
    roamingWaveHeightSlowCurve: (v) => sanitizeMoveCurve(v, DEFAULT_WAVE_HEIGHT_SLOW_CURVE),
    roamingWaveSpeedSlowCurve: (v) => sanitizeMoveCurve(v, DEFAULT_WAVE_SPEED_SLOW_CURVE),
    roamingWaveSpeedTarget: sanitizeRoamingWaveSpeedTarget,
  });
  // GAMEPAD (apps/gamepad): game controller → HUD sticks + a few buttons.
  const gamepad = useAppSettings(GAMEPAD_DEFAULTS, initial);
  // VOICE (apps/voice): voice commands for modes, moves and every setting.
  const voice = useAppSettings(VOICE_DEFAULTS, initial);
  // PIP (apps/pip): the bath in a floating Picture-in-Picture window.
  const pip = useAppSettings(PIP_DEFAULTS, initial);
  // THEREMIN (apps/theremin): played with the hands in front of the camera, over the water. Always
  // off at the start, so the camera only ever opens when somebody switches it on.
  const theremin = useAppSettings(THEREMIN_DEFAULTS, { ...initial, thereminOn: false });
  const thereminSettingsRef = useRef(theremin.values);
  thereminSettingsRef.current = theremin.values;
  // SYNT (apps/synth): grains, effects, gestures and keys for the theremin.
  const synth = useAppSettings(SYNTH_DEFAULTS, initial);
  const synthSettingsRef = useRef(synth.values);
  synthSettingsRef.current = synth.values;
  // ACKORD (apps/chords): chord progressions and finger melodies for the theremin.
  const chords = useAppSettings(CHORDS_DEFAULTS, initial);
  const chordsSettingsRef = useRef(chords.values);
  chordsSettingsRef.current = chords.values;
  // NYNNA (apps/hum): a humming voice that joins the chords.
  const hum = useAppSettings(HUM_DEFAULTS, initial);
  const humSettingsRef = useRef(hum.values);
  humSettingsRef.current = hum.values;
  // BODYMIN (apps/bodymin): the whole body plays the theremin.
  const bodymin = useAppSettings(BODYMIN_DEFAULTS, initial);
  const bodyminSettingsRef = useRef(bodymin.values);
  bodyminSettingsRef.current = bodymin.values;
  const [worldBoundaryOn, setWorldBoundaryOn] = useState(initial.worldBoundaryOn);
  const [worldBoundarySize, setWorldBoundarySize] = useState(initial.worldBoundarySize);
  const [worldBoundaryHeight, setWorldBoundaryHeight] = useState(initial.worldBoundaryHeight);
  const [worldBoundaryYExtend, setWorldBoundaryYExtend] = useState(initial.worldBoundaryYExtend);
  const [waterFullWorld, setWaterFullWorld] = useState(initial.waterFullWorld);
  const [liveMode, setLiveMode] = useState(initial.liveMode);
  // Every installed app's own metadata (public/apps/apps.json) — used to
  // label/group scene/environment/surface/audio options by which app they
  // shipped with (see ScenerySelectorDialog); apps are a packaging unit
  // only, so this never restricts which options are selectable.
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [sceneId, setSceneId] = useState<string | null>(initial.sceneId);
  const [envId, setEnvId] = useState<string | null>(initial.envId);
  const [envEra, setEnvEra] = useState<string | null>(initial.envEra);
  const [envTime, setEnvTime] = useState<string | null>(initial.envTime);
  // ASSETS: levels and environments published in Spacify, listed after the
  // shipped ones while the app is on (src/apps/assets/useAssets.ts).
  const { assets: remoteAssets, controls: assetsControls } = useAssets({
    available: useAppEnabled(appFlags, "assets"),
    sceneId,
    envId,
    clearScene: () => setSceneId(null),
    clearEnv: () => {
      setEnvId(null);
      setEnvEra(null);
      setEnvTime(null);
    },
  });
  // Loadable scenes discovered by walking every installed app's manifest.json.
  const [catalogScenes, setCatalogScenes] = useState<AppSceneEntry[]>([]);
  // EGNA SCENER: .glb files the player imported from their own device and
  // kept on it (src/lib/userScenes.ts). null until IndexedDB has answered.
  const [userScenes, setUserScenes] = useState<UserSceneMeta[] | null>(null);
  const [userSceneBusy, setUserSceneBusy] = useState(false);
  // The scene list every picker shows: the shipped scenes, those of ASSETS,
  // then the player's own imports.
  const scenes = useMemo<AppSceneEntry[]>(
    () => [
      ...catalogScenes,
      ...(remoteAssets?.scenes ?? []),
      ...(userScenes ?? []).map((u) => ({ id: u.id, name: u.name, appId: USER_SCENE_APP_ID })),
    ],
    [catalogScenes, remoteAssets, userScenes],
  );
  // DEKORATIONER: the player's own .glb models placed in the current scene
  // (src/apps/decorations/useDecorations.ts, src/apps/decorations/DecorationPanel.tsx).
  const deco = useDecorations({
    initial: initial.decorations,
    sceneId,
    sceneName: sceneId
      ? (scenes.find((s) => s.id === sceneId)?.name ?? sceneId)
      : t("decorations.noScene"),
    onPlacingStart: () => setSettingsOpen(false),
    extraKeptSrcs: () =>
      JSON.stringify([savedPresets, savedStates]).match(/local:deco:[\w-]+/g) ?? [],
  });
  const decoPlacingRef = useRef(deco.controls.placing);
  decoPlacingRef.current = deco.controls.placing;
  // Named respawn points for the current scene, from its manifest's
  // "locations"/"places" list (see resolveSpawnLocations) — always at least
  // one entry (the {0,0,0} fallback when the manifest defines none).
  const [spawnLocations, setSpawnLocations] = useState<SpawnLocation[]>([DEFAULT_SPAWN_LOCATION]);
  const [spawnLocationId, setSpawnLocationId] = useState<string | null>(initial.spawnLocationId);
  // Real-skybox environments discovered by walking every installed app's manifest.json.
  const [catalogEnvironments, setCatalogEnvironments] = useState<AppEnvironmentEntry[]>([]);
  const environments = useMemo(
    () => [...catalogEnvironments, ...(remoteAssets?.environments ?? [])],
    [catalogEnvironments, remoteAssets],
  );
  // DATE & TIME TRAVEL — see src/lib/timeTravel.ts and the clock readout/
  // dialog below the persistent brand mark in the HUD.
  const [timeTravelBaseMs, setTimeTravelBaseMs] = useState(initial.timeTravelBaseMs);
  const [timeTravelSetAtMs, setTimeTravelSetAtMs] = useState(initial.timeTravelSetAtMs);
  const [timeSeasonalSync, setTimeSeasonalSync] = useState(initial.timeSeasonalSync);
  // Master on/off for the whole feature — see its Settings-type comment.
  const [clockOn, setClockOn] = useState(initial.clockOn);
  const [timeTravelOpen, setTimeTravelOpen] = useState(false);
  // Starts null (rather than `new Date()`) so the server-rendered markup and
  // the client's first pass agree — a live clock value would almost always
  // differ between the two (different instant, and often a different
  // timezone), causing a hydration mismatch. The ticking effect below sets
  // it on mount instead, client-side only.
  const [simNow, setSimNow] = useState<Date | null>(null);
  // Memoized so the Intl-backed formatting only runs when simNow itself
  // changes (once a minute) rather than on every one of this large
  // component's re-renders (e.g. every tick of a dragged slider) — Intl
  // calls are comparatively expensive to redo that often.
  const simNowLabel = useMemo(
    () => simNow?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) ?? null,
    [simNow],
  );
  // Tracks whether the current envEra="future" was applied automatically by
  // the year-2100 gate below, so it can be reverted automatically too —
  // without ever overriding an era the user picked by hand.
  const autoFuturisticEraRef = useRef(false);
  // Selectable water-surface reflection presets discovered by walking every
  // installed app's manifest.json.
  const [surfaces, setSurfaces] = useState<AppSurfaceEntry[]>([]);
  const [surfaceId, setSurfaceId] = useState<string | null>(initial.surfaceId);
  // Per-app audio tracks (public/apps/<appId>/audio/*), appended after the
  // built-in WATER_SOUNDS entries — see allWaterSounds below.
  const [appAudioTracks, setAppAudioTracks] = useState<AppAudioEntry[]>([]);
  // Per-app "sounds" manifest entries — the recorded wind sounds (type
  // "wind") the VINDLJUD source picker offers (apps/wind/WindPanel.tsx).
  const [appSounds, setAppSounds] = useState<AppSoundEntry[]>([]);
  const [reflStrength, setReflStrength] = useState(initial.reflStrength);
  const [bottomColor, setBottomColor] = useState(initial.bottomColor);
  const [sphereMaterial, setSphereMaterial] = useState(initial.sphereMaterial);
  const [waterCloudsOn, setWaterCloudsOn] = useState(initial.waterCloudsOn);
  const [sphereStrength, setSphereStrength] = useState(initial.sphereStrength);
  const [raytracedMaterial, setRaytracedMaterial] = useState(initial.raytracedMaterial);
  const [raytracedStrength, setRaytracedStrength] = useState(initial.raytracedStrength);
  const [trochoid, setTrochoid] = useState(initial.trochoid);
  const [heaveSkew, setHeaveSkew] = useState(initial.heaveSkew);
  const [causticsOn, setCausticsOn] = useState(initial.causticsOn);
  const [chromaticAberrationOn, setChromaticAberrationOn] = useState(initial.chromaticAberrationOn);
  const [chromaticAberrationAmount, setChromaticAberrationAmount] = useState(
    initial.chromaticAberrationAmount,
  );
  const [betterLightingOn, setBetterLightingOn] = useState(initial.betterLightingOn);
  const [lightingReflStrength, setLightingReflStrength] = useState(initial.lightingReflStrength);
  const [shadowsOn, setShadowsOn] = useState(initial.shadowsOn);
  const retro = useAppSettings(RETRO_DEFAULTS, initial);
  const { retroOn, retroPalette, retroPixelSize, retroDither, retroScanlines } = retro.values;
  const {
    retroOn: setRetroOn,
    retroPalette: setRetroPalette,
    retroPixelSize: setRetroPixelSize,
    retroDither: setRetroDither,
    retroScanlines: setRetroScanlines,
  } = retro.setters;
  const { reset: resetRetro, patch: patchRetro } = retro;
  // ANALOG TV (apps/analog-tv): PAL/NTSC broadcast post-process.
  const analogTv = useAppSettings(ANALOG_TV_DEFAULTS, initial);
  const { reset: resetAnalogTv, patch: patchAnalogTv } = analogTv;
  const analogTvSettingsRef = useRef(analogTv.values);
  analogTvSettingsRef.current = analogTv.values;
  const [waterGlowOn, setWaterGlowOn] = useState(initial.waterGlowOn);
  const [waterGlowColor, setWaterGlowColor] = useState(initial.waterGlowColor);
  const [waterGlowStrength, setWaterGlowStrength] = useState(initial.waterGlowStrength);
  const [waterGlowEveningOnly, setWaterGlowEveningOnly] = useState(initial.waterGlowEveningOnly);
  const dayNight = useAppSettings(DAY_NIGHT_DEFAULTS, initial, {
    dayNightClockSpeed: (v) =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(1000, Math.max(0, v)) : 1,
    dayNightTimelineColor: (v) =>
      typeof v === "string" && /^#[\da-f]{6}$/i.test(v)
        ? v
        : DAY_NIGHT_DEFAULTS.dayNightTimelineColor,
    dayNightLiveColor: (v) =>
      typeof v === "string" && /^#[\da-f]{6}$/i.test(v) ? v : DAY_NIGHT_DEFAULTS.dayNightLiveColor,
  });
  const {
    envDaylightTintOn,
    envDaylightTintStrength,
    envDayNightAutoOn,
    envSunTintOn,
    dayNightClockSpeed,
    dayNightTimelineColor,
    dayNightLiveColor,
  } = dayNight.values;
  const {
    envDaylightTintOn: setEnvDaylightTintOn,
    envDaylightTintStrength: setEnvDaylightTintStrength,
    envDayNightAutoOn: setEnvDayNightAutoOn,
    envSunTintOn: setEnvSunTintOn,
    dayNightClockSpeed: setDayNightClockSpeed,
    dayNightTimelineColor: setDayNightTimelineColor,
    dayNightLiveColor: setDayNightLiveColor,
  } = dayNight.setters;
  const { reset: resetDaynight, patch: patchDaynight } = dayNight;
  const snow = useAppSettings(SNOW_DEFAULTS, initial);
  const { snowOn, snowAmount, snowIntensity, snowCoverOn, snowCoverStrength, snowGrayBackdropOn } =
    snow.values;
  const {
    snowOn: setSnowOn,
    snowAmount: setSnowAmount,
    snowIntensity: setSnowIntensity,
    snowCoverOn: setSnowCoverOn,
    snowCoverStrength: setSnowCoverStrength,
    snowGrayBackdropOn: setSnowGrayBackdropOn,
  } = snow.setters;
  const { reset: resetSnow, patch: patchSnow } = snow;
  const rain = useAppSettings(RAIN_DEFAULTS, initial);
  const {
    rainOn,
    rainAmount,
    rainIntensity,
    rainDropLength,
    rainDropSize,
    rainOpacity,
    rainColor,
    rainSplashesOn,
    rainSoundOn,
    rainVolume,
  } = rain.values;
  const {
    rainOn: setRainOn,
    rainAmount: setRainAmount,
    rainIntensity: setRainIntensity,
    rainDropLength: setRainDropLength,
    rainDropSize: setRainDropSize,
    rainOpacity: setRainOpacity,
    rainColor: setRainColor,
    rainSplashesOn: setRainSplashesOn,
    rainSoundOn: setRainSoundOn,
    rainVolume: setRainVolume,
  } = rain.setters;
  const { reset: resetRain, patch: patchRain } = rain;
  const fireworks = useAppSettings(FIREWORKS_DEFAULTS, initial);
  const {
    fireworksOn,
    fireworksIntensity,
    fireworksRate,
    fireworksDistance,
    fireworksLightsOn,
    fireworksLightStrength,
    fireworksSoundOn,
    fireworksVolume,
  } = fireworks.values;
  const {
    fireworksOn: setFireworksOn,
    fireworksIntensity: setFireworksIntensity,
    fireworksRate: setFireworksRate,
    fireworksDistance: setFireworksDistance,
    fireworksLightsOn: setFireworksLightsOn,
    fireworksLightStrength: setFireworksLightStrength,
    fireworksSoundOn: setFireworksSoundOn,
    fireworksVolume: setFireworksVolume,
  } = fireworks.setters;
  const { reset: resetFireworks, patch: patchFireworks } = fireworks;
  const confetti = useAppSettings(CONFETTI_DEFAULTS, initial);
  const { confettiOn, confettiAmount, confettiIntensity, confettiPalette, confettiFlutter } =
    confetti.values;
  const {
    confettiOn: setConfettiOn,
    confettiAmount: setConfettiAmount,
    confettiIntensity: setConfettiIntensity,
    confettiPalette: setConfettiPalette,
    confettiFlutter: setConfettiFlutter,
  } = confetti.setters;
  const { reset: resetConfetti, patch: patchConfetti } = confetti;
  const neon = useAppSettings(NEON_DEFAULTS, initial, { neonEdgeFilter: sanitizeEdgeFilter });
  const {
    neonOn,
    neonMode,
    neonPrimary,
    neonSecondary,
    neonTint,
    neonTintAmount,
    neonStrength,
    neonWidth,
    neonFrequency,
    neonEdgeFilter,
    neonAccentColor,
    neonGlowFollow,
  } = neon.values;
  const {
    neonOn: setNeonOn,
    neonMode: setNeonMode,
    neonPrimary: setNeonPrimary,
    neonSecondary: setNeonSecondary,
    neonTint: setNeonTint,
    neonTintAmount: setNeonTintAmount,
    neonStrength: setNeonStrength,
    neonWidth: setNeonWidth,
    neonFrequency: setNeonFrequency,
    neonEdgeFilter: setNeonEdgeFilter,
    neonAccentColor: setNeonAccentColor,
  } = neon.setters;
  const { reset: resetNeon, patch: patchNeon } = neon;
  const aurora = useAppSettings(AURORA_DEFAULTS, initial);
  const {
    auroraOn,
    auroraIntensity,
    auroraAmount,
    auroraSpeed,
    auroraHeight,
    auroraPalette,
    auroraColorMain,
    auroraColorTop,
    auroraDaylightOn,
  } = aurora.values;
  const {
    auroraOn: setAuroraOn,
    auroraIntensity: setAuroraIntensity,
    auroraAmount: setAuroraAmount,
    auroraSpeed: setAuroraSpeed,
    auroraHeight: setAuroraHeight,
    auroraPalette: setAuroraPalette,
    auroraColorMain: setAuroraColorMain,
    auroraColorTop: setAuroraColorTop,
    auroraDaylightOn: setAuroraDaylightOn,
  } = aurora.setters;
  const { reset: resetAurora, patch: patchAurora } = aurora;
  const underwaterFog = useAppSettings(UNDERWATER_FOG_DEFAULTS, initial);
  // VÅGKURVA (apps/wave-shape): the drawn wave-shape curve.
  const waveShape = useAppSettings(WAVE_SHAPE_DEFAULTS, initial, {
    waveShapePoints: sanitizeWaveShapePoints,
    waveShapeInterp: (v) => (v === "curve" ? "curve" : "smooth"),
  });
  const waveShapeSettingsRef = useRef(waveShape.values);
  waveShapeSettingsRef.current = waveShape.values;
  const underwaterFogAppOn = useAppEnabled(appFlags, "underwater-fog");
  const roamingAppOn = useAppEnabled(appFlags, "roaming");
  const gamepadAppOn = useAppEnabled(appFlags, "gamepad");
  const voiceAppOn = useAppEnabled(appFlags, "voice");
  const pipAppOn = useAppEnabled(appFlags, "pip");
  const thereminAppOn = useAppEnabled(appFlags, "theremin");
  const synthAppOn = useAppEnabled(appFlags, "synth");
  const cameraViewsAppOn = useAppEnabled(appFlags, "camera-views");
  const fireworksAppOn = useAppEnabled(appFlags, "fireworks");
  const pipActive = usePictureInPicture(pip.values, pipAppOn, {
    message: t("pip.placeholder"),
    back: t("pip.back"),
  });
  const {
    underwaterFogOn,
    underwaterFogColor,
    underwaterFogOpacity,
    underwaterFogWaterColorAuto,
    underwaterFogWaterColor,
    underwaterFogWaterOpacity,
    underwaterFogIntensity,
    underwaterFogSpread,
    underwaterFogCurve,
    underwaterFogFeather,
    underwaterFogDistance,
    underwaterFogOffset,
    underwaterFogSubmergedOnly,
    underwaterFogBlend,
  } = underwaterFog.values;
  const {
    underwaterFogOn: setUnderwaterFogOn,
    underwaterFogColor: setUnderwaterFogColor,
    underwaterFogOpacity: setUnderwaterFogOpacity,
    underwaterFogWaterColorAuto: setUnderwaterFogWaterColorAuto,
    underwaterFogWaterColor: setUnderwaterFogWaterColor,
    underwaterFogWaterOpacity: setUnderwaterFogWaterOpacity,
    underwaterFogIntensity: setUnderwaterFogIntensity,
    underwaterFogSpread: setUnderwaterFogSpread,
    underwaterFogCurve: setUnderwaterFogCurve,
    underwaterFogFeather: setUnderwaterFogFeather,
    underwaterFogDistance: setUnderwaterFogDistance,
    underwaterFogOffset: setUnderwaterFogOffset,
    underwaterFogSubmergedOnly: setUnderwaterFogSubmergedOnly,
    underwaterFogBlend: setUnderwaterFogBlend,
  } = underwaterFog.setters;
  const { reset: resetUnderwaterfog, patch: patchUnderwaterfog } = underwaterFog;
  const [cameraMode, setCameraModeRaw] = useState<CameraMode>(initial.cameraMode);
  // A mode whose app is switched off (APPS) can't be entered: SIMMARE instead.
  const setCameraMode = useCallback((v: SetStateAction<CameraMode>) => {
    setCameraModeRaw((cur) => {
      const next = typeof v === "function" ? v(cur) : v;
      return isModeEnabled(next) ? next : fallbackMode();
    });
  }, []);
  const enabledCameraModes = useEnabledModes();
  const tornadoAppOn = useTornadoAppOn();
  const rideAppOn = useRideAppOn();
  const [noclipSpeed, setNoclipSpeed] = useState(initial.noclipSpeed);
  const [noclipFallRiseSpeed, setNoclipFallRiseSpeed] = useState(initial.noclipFallRiseSpeed);
  const [noclipVertEaseTime, setNoclipVertEaseTime] = useState(initial.noclipVertEaseTime);
  const [bodyflightAirflow, setBodyflightAirflow] = useState(initial.bodyflightAirflow);
  const [bodyflightGravity, setBodyflightGravity] = useState(initial.bodyflightGravity);
  const [bodyflightHoverHeight, setBodyflightHoverHeight] = useState(initial.bodyflightHoverHeight);
  // Resting altitude the pendulum hangs from — GUNGA POSITION Y. Renamed from
  // the old "swingHeight" (which was confusingly close to swingYAmplitude,
  // the actual up/down excursion, now called GUNGA HÖJD below).
  const [swingPositionY, setSwingPositionY] = useState(initial.swingPositionY);
  const [swingIntensity, setSwingIntensity] = useState(initial.swingIntensity);
  const [swingSpeed, setSwingSpeed] = useState(initial.swingSpeed);
  const [swingForwardAngle, setSwingForwardAngle] = useState(initial.swingForwardAngle);
  const [swingBackwardAngle, setSwingBackwardAngle] = useState(initial.swingBackwardAngle);
  const [swingLeftAngle, setSwingLeftAngle] = useState(initial.swingLeftAngle);
  const [swingRightAngle, setSwingRightAngle] = useState(initial.swingRightAngle);
  const [swingForwardPace, setSwingForwardPace] = useState(initial.swingForwardPace);
  const [swingBackwardPace, setSwingBackwardPace] = useState(initial.swingBackwardPace);
  const [swingLeftPace, setSwingLeftPace] = useState(initial.swingLeftPace);
  const [swingRightPace, setSwingRightPace] = useState(initial.swingRightPace);
  const [swingMirror, setSwingMirror] = useState(initial.swingMirror);
  // SPEGLA MOTSATT: the setters the UI uses. With mirroring on, setting one
  // direction also sets its opposite (forward<->back, left<->right) to the
  // same value; the plain setters above are for presets, links and reset.
  const mirroredSwingSetter =
    (
      own: Dispatch<SetStateAction<number>>,
      other: Dispatch<SetStateAction<number>>,
      current: number,
    ): Dispatch<SetStateAction<number>> =>
    (action) => {
      const next = typeof action === "function" ? action(current) : action;
      own(next);
      if (swingMirror) other(next);
    };
  const setSwingForwardAngleUi = mirroredSwingSetter(
    setSwingForwardAngle,
    setSwingBackwardAngle,
    swingForwardAngle,
  );
  const setSwingBackwardAngleUi = mirroredSwingSetter(
    setSwingBackwardAngle,
    setSwingForwardAngle,
    swingBackwardAngle,
  );
  const setSwingLeftAngleUi = mirroredSwingSetter(
    setSwingLeftAngle,
    setSwingRightAngle,
    swingLeftAngle,
  );
  const setSwingRightAngleUi = mirroredSwingSetter(
    setSwingRightAngle,
    setSwingLeftAngle,
    swingRightAngle,
  );
  const setSwingForwardPaceUi = mirroredSwingSetter(
    setSwingForwardPace,
    setSwingBackwardPace,
    swingForwardPace,
  );
  const setSwingBackwardPaceUi = mirroredSwingSetter(
    setSwingBackwardPace,
    setSwingForwardPace,
    swingBackwardPace,
  );
  const setSwingLeftPaceUi = mirroredSwingSetter(
    setSwingLeftPace,
    setSwingRightPace,
    swingLeftPace,
  );
  const setSwingRightPaceUi = mirroredSwingSetter(
    setSwingRightPace,
    setSwingLeftPace,
    swingRightPace,
  );
  const [swingCameraTilt, setSwingCameraTilt] = useState(initial.swingCameraTilt);
  // Additional horizontal sway layered over the directional pendulum angles.
  const [swingXFactor, setSwingXFactor] = useState(initial.swingXFactor);
  // Vertical swing excursion in meters (GUNGA HÖJD) — independent of GUNGA
  // POSITION Y (the resting altitude), so the pendulum can swing tens of
  // thousands of meters up/down from wherever it rests.
  const [swingHeight, setSwingHeight] = useState(initial.swingHeight);
  const [swingYWaveform, setSwingYWaveform] = useState<SwingYWaveform>(initial.swingYWaveform);
  const [swingHook, setSwingHook] = useState<string>(initial.swingHook ?? "");
  const [swingCordColor, setSwingCordColor] = useState<string>(initial.swingCordColor);
  const [swingCordThickness, setSwingCordThickness] = useState<number>(initial.swingCordThickness);
  const [swingCordSoftness, setSwingCordSoftness] = useState<number>(initial.swingCordSoftness);
  // Names of the loaded scene's "-hook" objects (fills when the scene loads).
  const [sceneHooks, setSceneHooks] = useState<string[]>([]);
  // XZ pendulum pad (shown only in swing mode): which horizontal direction
  // the swing arcs along, and how far. Live input, not persisted.
  const [swingPad, setSwingPad] = useState({ x: 0, y: 0 });
  const [swingKeepSpeed, setSwingKeepSpeed] = useState(initial.swingKeepSpeed);
  const [swingKeepSpeedRefHeight, setSwingKeepSpeedRefHeight] = useState(
    initial.swingKeepSpeedRefHeight,
  );
  const [swingPreset, setSwingPreset] = useState<SwingPreset>(initial.swingPreset);
  // FREAK OUT: carousel ring layered on top of GUNGA's pendulum — see the
  // freakOut* Persisted fields' comment in settingsShared.ts.
  const [freakOutOn, setFreakOutOn] = useState(initial.freakOutOn);
  const [freakOutSwingAxis, setFreakOutSwingAxis] = useState(initial.freakOutSwingAxis);
  const [freakOutSwingAngle, setFreakOutSwingAngle] = useState(initial.freakOutSwingAngle);
  const [freakOutSwingAxis2, setFreakOutSwingAxis2] = useState(initial.freakOutSwingAxis2);
  const [freakOutSwingAngle2, setFreakOutSwingAngle2] = useState(initial.freakOutSwingAngle2);
  const [freakOutSwingSpeed, setFreakOutSwingSpeed] = useState(initial.freakOutSwingSpeed);
  const [freakOutSwingLength, setFreakOutSwingLength] = useState(initial.freakOutSwingLength);
  const [freakOutRingRadius, setFreakOutRingRadius] = useState(initial.freakOutRingRadius);
  const [freakOutRotationOn, setFreakOutRotationOn] = useState(initial.freakOutRotationOn);
  const [freakOutRotationAxis, setFreakOutRotationAxis] = useState<FreakOutAxis>(
    initial.freakOutRotationAxis,
  );
  const [freakOutRotationSpeed, setFreakOutRotationSpeed] = useState(initial.freakOutRotationSpeed);
  const [freakOutRotationPeakSpeed, setFreakOutRotationPeakSpeed] = useState(
    initial.freakOutRotationPeakSpeed,
  );
  const [freakOutRotationRecovery, setFreakOutRotationRecovery] = useState(
    initial.freakOutRotationRecovery,
  );
  const [freakOutRotationOscillate, setFreakOutRotationOscillate] = useState(
    initial.freakOutRotationOscillate,
  );
  const [freakOutRotationOscillateSpeed, setFreakOutRotationOscillateSpeed] = useState(
    initial.freakOutRotationOscillateSpeed,
  );
  const [freakOutRotationOscillateEveryOther, setFreakOutRotationOscillateEveryOther] = useState(
    initial.freakOutRotationOscillateEveryOther,
  );
  const [freakOutRotationKickOn, setFreakOutRotationKickOn] = useState(
    initial.freakOutRotationKickOn,
  );
  const [freakOutRotationKick, setFreakOutRotationKick] = useState(initial.freakOutRotationKick);
  const [freakOutFloatYOffset, setFreakOutFloatYOffset] = useState(initial.freakOutFloatYOffset);
  const [freakOutOverlayOn, setFreakOutOverlayOn] = useState(initial.freakOutOverlayOn);
  const [freakOutRotationDirection, setFreakOutRotationDirection] = useState<TornadoDirection>(
    initial.freakOutRotationDirection,
  );
  const [freakOutViewFixedHeading, setFreakOutViewFixedHeading] = useState(
    initial.freakOutViewFixedHeading,
  );
  const [freakOutShowArm, setFreakOutShowArm] = useState(initial.freakOutShowArm);
  const [freakOutShowFrame, setFreakOutShowFrame] = useState(initial.freakOutShowFrame);
  const [freakOutShowTopRing, setFreakOutShowTopRing] = useState(initial.freakOutShowTopRing);
  const [freakOutShowHub, setFreakOutShowHub] = useState(initial.freakOutShowHub);
  const [freakOutRingLevel, setFreakOutRingLevel] = useState(initial.freakOutRingLevel);
  const [freakOutSeatsOn, setFreakOutSeatsOn] = useState(initial.freakOutSeatsOn);
  const [freakOutSeatCount, setFreakOutSeatCount] = useState(initial.freakOutSeatCount);
  const [freakOutCameraSeat, setFreakOutCameraSeat] = useState(initial.freakOutCameraSeat);
  const [freakOutSeatPostLength, setFreakOutSeatPostLength] = useState(
    initial.freakOutSeatPostLength,
  );
  const [freakOutSeatColor, setFreakOutSeatColor] = useState(initial.freakOutSeatColor);
  const [freakOutRingColor, setFreakOutRingColor] = useState(initial.freakOutRingColor);
  const [freakOutPostColor, setFreakOutPostColor] = useState(initial.freakOutPostColor);
  const [freakOutArmColor, setFreakOutArmColor] = useState(initial.freakOutArmColor);
  const [freakOutFrameColor, setFreakOutFrameColor] = useState(initial.freakOutFrameColor);
  // Unified TORNADO toggle, shared by GUNGA (swing) and flying (noclip/
  // watercraft) alike: instead of a back-and-forth pendulum arc / plain
  // manual flight, the camera orbits a circle around the anchor (posRef) —
  // see the cameraMode==="swing"/"noclip"/"watercraft" branches below.
  // While swinging, this also opens a real water whirlpool centered at that
  // same anchor (tornadoOpening controls its throat width; see uVortex*
  // below) — flying never shows that water effect. tornadoFollowCenter
  // additionally eases the camera's look direction toward that center
  // instead of leaving it wherever NAV/LOOK already has it facing.
  // Activating/deactivating this eases in/out (see tornadoBlendRef/
  // vortexBlendRef in the physics loop) rather than snapping instantly.
  const [tornadoOn, setTornadoOn] = useState(initial.tornadoOn);
  const [tornadoRadius, setTornadoRadius] = useState(initial.tornadoRadius);
  const [tornadoSpeed, setTornadoSpeed] = useState(initial.tornadoSpeed);
  // EXTREME (src/lib/extremeLimits.ts): the high maximums on VÅG, SVAJ,
  // SVALL, STRÖM, NAV, TORNADO, GUNGA and FREAK OUT only apply while EXTREME
  // is on; otherwise every one of them tops out at ~25 %. Whenever they don't apply, anything above the everyday max is
  // clamped down to it when EXTREME is turned off. Values typed in by hand
  // (or loaded from a preset/badlänk) are not clamped otherwise.
  const [extremeLimits] = useExtremeLimits();
  const mx = (control: LimitedControl) => limitMax(control, extremeLimits);
  const extremeLimitsRef = useRef(extremeLimits);
  extremeLimitsRef.current = extremeLimits;
  // Only on the switch from on to off: a value typed in by hand past the
  // slider's max (SettingRow's typed override) is kept as-is, also after a
  // reload, as long as EXTREME isn't being turned off right now.
  const extremeWasOnRef = useRef(extremeLimits);
  useEffect(() => {
    const wasOn = extremeWasOnRef.current;
    extremeWasOnRef.current = extremeLimits;
    if (extremeLimits || !wasOn) return;
    const clamp = (control: LimitedControl, value: number, set: (v: number) => void) => {
      const max = limitMax(control, false);
      if (value > max) set(max);
    };
    clamp("waveAmp", waveAmp, setWaveAmp);
    clamp("swayAmp", swayAmp, setSwayAmp);
    clamp("surgeAmp", surgeAmp, setSurgeAmp);
    clamp("tornadoRadius", tornadoRadius, setTornadoRadius);
    clamp("tornadoSpeed", tornadoSpeed, setTornadoSpeed);
    clamp("swingIntensity", swingIntensity, setSwingIntensity);
    clamp("swingSpeed", swingSpeed, setSwingSpeed);
    clamp("swingHeight", swingHeight, setSwingHeight);
    clamp("freakOutSwingSpeed", freakOutSwingSpeed, setFreakOutSwingSpeed);
    clamp("freakOutSwingLength", freakOutSwingLength, setFreakOutSwingLength);
    clamp("freakOutRingRadius", freakOutRingRadius, setFreakOutRingRadius);
    clamp("freakOutRotationSpeed", freakOutRotationSpeed, setFreakOutRotationSpeed);
    clamp("freakOutRotationKick", freakOutRotationKick, setFreakOutRotationKick);
    clamp("freakOutFloatYOffset", freakOutFloatYOffset, setFreakOutFloatYOffset);
    clamp("auroraIntensity", auroraIntensity, setAuroraIntensity);
    clamp("openDriftMagnitude", openDriftMagnitude, setOpenDriftMagnitude);
    clamp("openDriftRadius", openDriftRadius, setOpenDriftRadius);
    clamp("snowAmount", snowAmount, setSnowAmount);
    clamp("snowIntensity", snowIntensity, setSnowIntensity);
    clamp("rainAmount", rainAmount, setRainAmount);
    clamp("rainIntensity", rainIntensity, setRainIntensity);
    clamp("fireworksIntensity", fireworksIntensity, setFireworksIntensity);
    clamp("fireworksRate", fireworksRate, setFireworksRate);
    clamp("confettiAmount", confettiAmount, setConfettiAmount);
    clamp("confettiIntensity", confettiIntensity, setConfettiIntensity);
  }, [
    extremeLimits,
    rainAmount,
    rainIntensity,
    openDriftMagnitude,
    openDriftRadius,
    auroraIntensity,
    fireworksIntensity,
    fireworksRate,
    snowAmount,
    snowIntensity,
    setSnowAmount,
    setSnowIntensity,
    setAuroraIntensity,
    setRainAmount,
    setRainIntensity,
    setOpenDriftMagnitude,
    setOpenDriftRadius,
    setFireworksIntensity,
    setFireworksRate,
    setConfettiAmount,
    setConfettiIntensity,
    confettiAmount,
    confettiIntensity,
    waveAmp,
    swayAmp,
    surgeAmp,
    tornadoRadius,
    tornadoSpeed,
    swingIntensity,
    swingSpeed,
    swingHeight,
    freakOutSwingSpeed,
    freakOutSwingLength,
    freakOutRingRadius,
    freakOutRotationSpeed,
    freakOutRotationKick,
    freakOutFloatYOffset,
  ]);
  const [tornadoDirection, setTornadoDirection] = useState<TornadoDirection>(
    initial.tornadoDirection,
  );
  const [tornadoOpening, setTornadoOpening] = useState(initial.tornadoOpening);
  const [tornadoFollowCenter, setTornadoFollowCenter] = useState(initial.tornadoFollowCenter);
  // Whirlpool center depth (0 = AUTO) and what the camera does at the
  // whirlpool while swimming — see apps/tornado/settings.ts.
  const [tornadoCenterDepth, setTornadoCenterDepth] = useState(initial.tornadoCenterDepth);
  const [tornadoCameraBehavior, setTornadoCameraBehavior] = useState<TornadoCameraBehavior>(
    initial.tornadoCameraBehavior,
  );
  // WHIRLPOOL CYCLE: lift up and swing in the middle once the camera reaches
  // the whirlpool's center, and an optional smooth reset of the cycle some
  // seconds after that (whirlpoolCycleRef / resetWhirlpoolCycle below).
  const [tornadoCenterLift, setTornadoCenterLift] = useState(initial.tornadoCenterLift);
  const [tornadoAutoResetOn, setTornadoAutoResetOn] = useState(initial.tornadoAutoResetOn);
  const [tornadoAutoResetDelay, setTornadoAutoResetDelay] = useState(initial.tornadoAutoResetDelay);
  // TORNADO CLOUD: optional visible funnel-shaped cloud wrapping the active
  // tornado orbit — see tornadoCloudMeshRef further down.
  const [tornadoCloudOn, setTornadoCloudOn] = useState(initial.tornadoCloudOn);
  // Meters above the real water surface (at the tornado's own xz spot) the
  // TORNADO CLOUD's tip sits while swinging or flying — see
  // tornadoWaterHeightAt in the physics loop.
  const [tornadoCloudYOffset, setTornadoCloudYOffset] = useState(initial.tornadoCloudYOffset);
  // TORNADO SEQUENCE: an optional automatic drag-in/stay/exit loop layered on
  // top of the always-available manual NAV+current radial control — see
  // TornadoSequenceExitMode and the tornadoSequence* Persisted fields'
  // comments in settingsShared.ts, and tornadoSeqPhaseRef/
  // tornadoLiveRadiusRef/tornadoLiftOffsetRef in the physics loop below.
  const [tornadoSequenceOn, setTornadoSequenceOn] = useState(initial.tornadoSequenceOn);
  const [tornadoSequenceDragSpeed, setTornadoSequenceDragSpeed] = useState(
    initial.tornadoSequenceDragSpeed,
  );
  const [tornadoSequenceDragDuration, setTornadoSequenceDragDuration] = useState(
    initial.tornadoSequenceDragDuration,
  );
  const [tornadoSequenceStayDuration, setTornadoSequenceStayDuration] = useState(
    initial.tornadoSequenceStayDuration,
  );
  const [tornadoSequenceExitMode, setTornadoSequenceExitMode] = useState<TornadoSequenceExitMode>(
    initial.tornadoSequenceExitMode,
  );
  const [tornadoSequenceExitSpeed, setTornadoSequenceExitSpeed] = useState(
    initial.tornadoSequenceExitSpeed,
  );
  const [tornadoSequenceLiftHeight, setTornadoSequenceLiftHeight] = useState(
    initial.tornadoSequenceLiftHeight,
  );
  const [tornadoSequencePauseDuration, setTornadoSequencePauseDuration] = useState(
    initial.tornadoSequencePauseDuration,
  );
  // Interval session: automatically cycles the camera through whichever of
  // "float" (FRI/default)/"swing" (GUNGA, optionally TORNADO) are enabled
  // below, every intervalDuration seconds — see the session-driver effect
  // further down. intervalIndex/intervalProgress/intervalElapsedTotal are
  // runtime-only (not persisted) progress readouts for the bottom HUD bars.
  const [intervalSessionOn, setIntervalSessionOn] = useState(initial.intervalSessionOn);
  const [intervalDuration, setIntervalDuration] = useState(initial.intervalDuration);
  const [intervalSessionType, setIntervalSessionType] = useState<IntervalSessionType>(
    initial.intervalSessionType,
  );
  const [intervalCount, setIntervalCount] = useState(initial.intervalCount);
  const [intervalShowStats, setIntervalShowStats] = useState(initial.intervalShowStats);
  const [intervalIncludeFloat, setIntervalIncludeFloat] = useState(initial.intervalIncludeFloat);
  const [intervalIncludeSwing, setIntervalIncludeSwing] = useState(initial.intervalIncludeSwing);
  const [intervalIndex, setIntervalIndex] = useState(0);
  const [intervalProgress, setIntervalProgress] = useState(0);
  const [intervalElapsedTotal, setIntervalElapsedTotal] = useState(0);
  const intervalDurationRef = useRef(intervalDuration);
  const intervalSessionTypeRef = useRef(intervalSessionType);
  const intervalCountRef = useRef(intervalCount);
  useEffect(() => {
    intervalDurationRef.current = intervalDuration;
  }, [intervalDuration]);
  useEffect(() => {
    intervalSessionTypeRef.current = intervalSessionType;
  }, [intervalSessionType]);
  useEffect(() => {
    intervalCountRef.current = intervalCount;
  }, [intervalCount]);
  // Physical width/depth (meters) of the recentered water and cloud planes —
  // shared by the ocean surface and both cloud layers so all three always
  // extend exactly this far before their edge could show.
  const [surfaceArea, setSurfaceArea] = useState(initial.surfaceArea);
  const torusRings = useAppSettings(TORUS_RINGS_DEFAULTS, initial);
  const {
    torusRingsOn,
    torusRadius,
    torusTube,
    torusScale,
    torusOpacity,
    torusTextureIdx,
    torusCellSize,
    torusVerticalSpacing,
    torusVerticalCount,
    torusViewDistance,
    torusFadeDistance,
  } = torusRings.values;
  const {
    torusRingsOn: setTorusRingsOn,
    torusRadius: setTorusRadius,
    torusTube: setTorusTube,
    torusScale: setTorusScale,
    torusOpacity: setTorusOpacity,
    torusTextureIdx: setTorusTextureIdx,
    torusCellSize: setTorusCellSize,
    torusVerticalSpacing: setTorusVerticalSpacing,
    torusVerticalCount: setTorusVerticalCount,
    torusViewDistance: setTorusViewDistance,
    torusFadeDistance: setTorusFadeDistance,
  } = torusRings.setters;
  const { reset: resetTorusrings, patch: patchTorusrings } = torusRings;
  const [rotStick, setRotStick] = useState({ x: 0, y: 0 });
  const [lookSpinStick, setLookSpinStick] = useState({ x: 0, y: 0 });
  const [driftStick, setDriftStick] = useState({ x: 0, y: 0 });
  const [waveDirStick, setWaveDirStick] = useState({ x: 0, y: 0 });
  const [swayStick, setSwayStick] = useState({ x: 0, y: 0 });
  // Display-only pad state for SURGE's direction, kept in sync with
  // surgeDirRef the same way swayStick mirrors swayWorldRef — there's no
  // draggable on-screen pad for it (direction is set via the SURGE
  // DIRECTION dial in Settings), but the sync still needs a state setter to
  // trigger a re-render so that dial's live bearing readout stays fresh
  // while surgeRotationMode is turning or wandering it every frame.
  const [surgeStick, setSurgeStick] = useState({ x: 0, y: 0 });
  // Noclip's dedicated vertical (ascend/descend) joystick, shown in place of
  // STRÖM which has no meaning outside float mode. Sticky in the main HUD/
  // remote (see the JSX below) — it's noclip's own persistent "current",
  // not a momentary nudge, so it keeps climbing/descending after release.
  const [vertStick, setVertStick] = useState({ x: 0, y: 0 });
  // NOCLIP's horizontal counterpart to vertStick above — a sticky world-space
  // drift dial (same idea as float mode's STRÖM/driftStick, just its own
  // state since the two modes' drift directions are independent) that
  // replaces STRÖM/SVAJ's spot in the main HUD while in noclip.
  const [noclipDriftStick, setNoclipDriftStick] = useState({ x: 0, y: 0 });
  // BODYFLIGHT's KROPP stick (right side, above LOOK): the body's posture,
  // sticky so it holds a position once let go. |y| is how upright the body
  // is (0 = flat, belly to the ground; up = head up, down = head down) and x
  // banks it to slide sideways — see the bodyflight branch of the physics
  // loop.
  const [bodyStick, setBodyStick] = useState({ x: 0, y: 0 });
  // FRITT FALL / OMVÄND STIGNING: two small toggle dials flanking the y
  // drift pad in noclip, each pinning the vertical rate to a strong constant
  // dive/climb (overriding vertStick) while active — a quick way to commit to
  // a long, hands-off descent/ascent through the VÄRLDSGRÄNS y extension.
  // Mutually exclusive; toggling one off falls back to vertStick's own value.
  const [noclipFreeFallOn, setNoclipFreeFallOn] = useState(false);
  const [noclipReverseRiseOn, setNoclipReverseRiseOn] = useState(false);
  // Optional hands-off cycling between the two above: while on, flips FRITT
  // FALL/OMVÄND STIGNING back and forth every noclipAutoAlternateInterval
  // seconds, so noclip bobs up and down through the world boundary without
  // needing either toggle held. See the driver effect near
  // noclipAutoAlternateIntervalRef below.
  const [noclipAutoAlternateOn, setNoclipAutoAlternateOn] = useState(false);
  const [noclipAutoAlternateInterval, setNoclipAutoAlternateInterval] = useState(6);
  // Ambient wave motion for noclip: while either is on and neither FRITT
  // FALL nor OMVÄND STIGNING is active ("still"), the camera also picks up
  // the wave's own vertical heave / horizontal sway on top of its free
  // position — purely cosmetic, decoupled from actual depth (it applies the
  // same whether the camera is high above or deep under the surface), unlike
  // FLYT/VIRVEL's buoyancy which is the real physical response to floating.
  const [noclipHeaveOn, setNoclipHeaveOn] = useState(false);
  const [noclipSwayOn, setNoclipSwayOn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Quick per-camera-mode settings live behind their own bottom drawer (like
  // SETTINGS) rather than as always-on sliders, so a stray touch near
  // bottom-center can't accidentally nudge a value mid-session.
  const [cameraDrawerOpen, setCameraDrawerOpen] = useState(false);
  // Which tab the drawer above is showing — usually one of the camera modes
  // (kept independent of cameraMode itself, so it can be browsed without
  // switching modes, but re-synced to it below whenever cameraMode actually
  // changes) plus one extra "tornado" tab that isn't a camera mode at all,
  // just a settings category always available regardless of which mode is
  // active (mirrors the old standalone VIRVEL tab this drawer used to have),
  // and likewise a "torus" (BADRINGAR) and a "sky" (HIMMEL: sky & clouds) tab.
  type CameraDrawerTab = CameraMode | "tornado" | "freakout" | "torus" | "sky" | "level";
  const [cameraDrawerTab, setCameraDrawerTab] = useState<CameraDrawerTab>(cameraMode);
  // Named settings presets (save/load, in addition to file export/import
  // below) — kept in their own localStorage list, separate from the
  // always-on autosave under STORAGE_KEY. See src/lib/presets.ts.
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>(() => loadSavedPresets());
  // Named full-state saves (settings + player position/look + current/sway
  // direction) — see buildFullStateSnapshot/applyFullState below and
  // src/lib/presets.ts's separate "state" file kind/localStorage list.
  const [savedStates, setSavedStates] = useState<SavedState[]>(() => loadSavedStates());
  // Audit trail ("state history"). A store outside React state, so the
  // automatic snapshot every 10 s doesn't re-render this route; only the
  // settings panel's list subscribes to it. See src/lib/auditTrailStore.ts.
  const [auditTrail] = useState(() => createAuditTrailStore());
  const auditRecordRef = useRef<(reason: AuditReason, force?: boolean) => void>(() => {});
  // Named "scenery" presets (scene + environment/era/time + surface only) —
  // see src/lib/sceneryPresets.ts and the ScenerySelectorDialog this backs.
  // Separate from savedPresets above (a different, narrower field set than
  // any existing PresetScope covers) — user-saved ones live in localStorage
  // here, while appSceneryPresets holds each installed app's own shipped
  // defaults (read-only, fetched below once the app catalog loads).
  const [savedSceneryPresets, setSavedSceneryPresets] = useState<SavedSceneryPreset[]>(() =>
    loadSavedSceneryPresets(),
  );
  const [appSceneryPresets, setAppSceneryPresets] = useState<AppSceneryPreset[]>([]);
  // Optional: with "Sign in with Spacify" (SaveLoadMenu), the three saved
  // lists above also sync to the user's Spacify account. A no-op otherwise.
  useSpacifySync({
    state: syncedList(savedStates, setSavedStates, replaceSavedStates),
    preset: syncedList(savedPresets, setSavedPresets, replaceSavedPresets),
    scenery: syncedList(savedSceneryPresets, setSavedSceneryPresets, replaceSavedSceneryPresets),
  });
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // The Android app is always fullscreen (immersive, MainActivity hides the
  // status and navigation bars), so the HUD's fullscreen button only shows in
  // browsers. Set after mount so server and client markup match.
  const [nativeApp, setNativeApp] = useState(false);
  useEffect(() => setNativeApp(Capacitor.isNativePlatform()), []);
  const [shareBathOpen, setShareBathOpen] = useState(false);
  // Edit mode: freezes wave time and all camera bob/drift/walk physics so TV
  // panels can be moved/rotated/resized precisely without the world (or the
  // camera's own automatic buoyancy) shifting underneath the gesture.
  const [editMode, setEditMode] = useState(false);
  const editModeRef = useRef(editMode);
  useEffect(() => {
    editModeRef.current = editMode;
    tvManagerRef.current?.setEditMode(editMode);
  }, [editMode]);
  const idleTimerRef = useRef<number | null>(null);
  // The three.js scene graph (populated by the WebGL setup effect) and the
  // currently loaded .glb model, so the scene-selector effect can swap models
  // in and out without tearing down the whole renderer.
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const indoorAreasRef = useRef<THREE.Box3[]>([]);
  // The recentered water/cloud planes, so the YTA (surface area) setting can
  // rescale them live without tearing down the renderer.
  const oceanRef = useRef<THREE.Mesh | null>(null);
  // Coarse far tier of the ocean mesh — see OCEAN_FAR_INNER_RADIUS above for
  // why this is a second mesh instead of just scaling `ocean` itself.
  const farOceanRef = useRef<THREE.Mesh | null>(null);
  const midCloudsMeshRef = useRef<THREE.Mesh | null>(null);
  const skyCloudsMeshRef = useRef<THREE.Mesh | null>(null);
  // VÄRLDSGRÄNS's extra sky-cloud layers (see EXTEND_CLOUD_LAYER_* above) —
  // created once alongside skyClouds, repositioned every frame in animate().
  const extendCloudLayersRef = useRef<THREE.Mesh[]>([]);
  // Per-slot fade state for the extend layers above — layerIdx is which
  // altitude band each mesh slot last represented, opacity its current
  // MOLN TONING-eased alpha. When a slot's computed layerIdx changes (its
  // mesh just got recycled to tile a different, newly-approached altitude
  // band) its opacity is reset to 0 so it fades back in there instead of
  // popping in fully visible — see the animate() loop below.
  const extendCloudLayerStateRef = useRef<{ layerIdx: number; opacity: number }[]>([]);
  // Manages the CSS3DRenderer-backed "TV apparatus" panels layered on top of
  // the WebGL scene, sharing the same camera; see CSS3DTVManager.
  const tvManagerRef = useRef<CSS3DTVManager | null>(null);
  // Floating torus "bath rings" field, arrayed around the camera on an
  // invisible grid — see TorusRingField for the fade-in/out and grid logic.
  const torusRingsFxRef = useRef<TorusRingsRuntime | null>(null);
  // Non-null only when the current scene opts into bobbing; drives the model's
  // vertical motion from inside the animation loop.
  const modelBobRef = useRef<{ base: THREE.Vector3; bob: BobConfig } | null>(null);
  // SCENPLACERING: the loaded scene's own manifest (before any override), for
  // re-placing the model when an override changes, and for the settings rows.
  const sceneManifestRef = useRef<SceneManifest | null>(null);
  const [sceneManifestBase, setSceneManifestBase] = useState<ManifestTransform | null>(null);
  // Bumped whenever the model is re-placed, so cached fits (shadows) refit.
  const sceneTransformRevRef = useRef(0);
  // "Watercraft" camera mode's raft — block-building + brush-sculpting on a
  // raft that bobs on the real ocean; see WatercraftRig and the
  // cameraMode==="watercraft" wiring throughout this component. Built once
  // in the main scene-setup effect below and left in the scene for the
  // whole session (hidden via setVisible when not in watercraft mode)
  // rather than mounted/unmounted per mode switch, matching how
  // torusRingField/tvManager above are handled.
  const watercraftRigRef = useRef<WatercraftRig | null>(null);
  const [watercraftMode, setWatercraftMode] = useState<ToolMode>("build");
  const [watercraftBuildAction, setWatercraftBuildAction] = useState<BuildAction>("place");
  const [watercraftBlockType, setWatercraftBlockType] = useState(0);
  const [watercraftSculptAction, setWatercraftSculptAction] = useState<SculptAction>("raise");
  const [watercraftBrushRadius, setWatercraftBrushRadius] = useState(1.1);
  const [watercraftBrushStrength, setWatercraftBrushStrength] = useState(0.14);
  const [watercraftBlockCount, setWatercraftBlockCount] = useState(0);
  const [watercraftStatus, setWatercraftStatus] = useState<string | null>(null);
  // Push each watercraft HUD control straight into the live rig instance —
  // same pattern as the many <x>Ref.current = x effects further down for the
  // main scene's own settings, just scoped to a rig that's only ever built
  // once (see the setup effect) rather than every setting living on a ref
  // from the start.
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.mode = watercraftMode;
  }, [watercraftMode]);
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.buildAction = watercraftBuildAction;
  }, [watercraftBuildAction]);
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.blockType = watercraftBlockType;
  }, [watercraftBlockType]);
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.sculptAction = watercraftSculptAction;
  }, [watercraftSculptAction]);
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.brushRadius = watercraftBrushRadius;
  }, [watercraftBrushRadius]);
  useEffect(() => {
    if (watercraftRigRef.current) watercraftRigRef.current.brushStrength = watercraftBrushStrength;
  }, [watercraftBrushStrength]);
  useEffect(() => {
    if (!watercraftStatus) return;
    const id = window.setTimeout(() => setWatercraftStatus(null), 4000);
    return () => window.clearTimeout(id);
  }, [watercraftStatus]);

  // Export/import/reset for the watercraft build — see WatercraftHud below.
  // Entirely client-side: export saves a file to the device and import reads
  // one from it (src/lib/deviceFiles.ts), exactly like the rest of
  // this app's DELA BADLÄNK/save-state features never touch a server.
  const [watercraftConfirm, setWatercraftConfirm] = useState<{
    kind: "import" | "reset";
    file: File | null;
  } | null>(null);

  const watercraftExport = async () => {
    const rig = watercraftRigRef.current;
    if (!rig) return;
    setWatercraftStatus("Exporting…");
    try {
      const blob = await rig.exportGlb();
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `watercraft-${stamp}.glb`;
      const saved = await saveFileToDevice(filename, blob);
      setWatercraftStatus(saved ? `Saved ${filename}` : null);
    } catch (err) {
      console.error("Watercraft export failed", err);
      setWatercraftStatus("Export failed — see console");
    }
  };

  const watercraftRunImport = async (file: File) => {
    const rig = watercraftRigRef.current;
    if (!rig) return;
    setWatercraftStatus("Importing…");
    try {
      const result = await rig.importGlb(file);
      if (result.kind === "restored") setWatercraftStatus("World imported.");
    } catch (err) {
      console.error("Watercraft import failed", err);
      setWatercraftStatus("Import failed — is this a valid .glb?");
    }
  };

  const watercraftImportFile = (file: File) => {
    const rig = watercraftRigRef.current;
    if (rig && rig.blockCount > 0) {
      setWatercraftConfirm({ kind: "import", file });
    } else {
      void watercraftRunImport(file);
    }
  };

  const watercraftHandleReset = () => {
    const rig = watercraftRigRef.current;
    if (rig && rig.blockCount > 0) {
      setWatercraftConfirm({ kind: "reset", file: null });
    } else {
      rig?.reset();
      setWatercraftStatus("Cleared.");
    }
  };
  // The loaded environment skybox texture and whether it is currently shown, so
  // the animation loop can hide the procedural sky dome for a real equirect one.
  const envTextureRef = useRef<THREE.Texture | null>(null);
  const envActiveRef = useRef(false);
  const clockSyncRef = useRef(false);
  clockSyncRef.current = clockOn && timeSeasonalSync && !CLOCK_DISABLED_FOR_PERF_TEST;
  // The time of day the current environment skybox was painted at (its
  // manifest's timeOfDay, noon if it doesn't say) — the reference
  // DYGNSTONING tints relative to.
  const envRefTodRef = useRef(0.5);
  // DYGNSBYTE: the era's night skybox, loaded next to the day one (which then
  // sits in envTextureRef) when both exist, plus its own reference time.
  const envNightTextureRef = useRef<THREE.Texture | null>(null);
  const envNightRefTodRef = useRef(0);
  // Water-shader uniforms + reflection-texture plumbing, so the surface-selector
  // effect can feed a photo into the shader without rebuilding the material.
  const waterUniformsRef = useRef<Record<string, { value: unknown }> | null>(null);
  const reflTexRef = useRef<THREE.Texture | null>(null);
  const reflWhiteTexRef = useRef<THREE.Texture | null>(null);
  const maxAnisoRef = useRef(4);
  // Per-surface base reflection strength (from its manifest); the live STYRKA
  // dial multiplies it. Effective uReflMix = reflBase * reflStrength.
  const reflBaseRef = useRef(0);
  const reflStrengthRef = useRef(reflStrength);
  const surfaceIdRef = useRef(surfaceId);
  surfaceIdRef.current = surfaceId;
  const bottomColorRef = useRef(bottomColor);
  const sphereMaterialRef = useRef(sphereMaterial);
  const waterCloudsOnRef = useRef(waterCloudsOn);
  const sphereStrengthRef = useRef(sphereStrength);
  const raytracedMaterialRef = useRef(raytracedMaterial);
  const raytracedStrengthRef = useRef(raytracedStrength);
  const trochoidRef = useRef(trochoid);
  const heaveSkewRef = useRef(heaveSkew);
  const causticsOnRef = useRef(causticsOn);
  const chromaticAberrationOnRef = useRef(chromaticAberrationOn);
  const chromaticAberrationAmountRef = useRef(chromaticAberrationAmount);
  const betterLightingOnRef = useRef(betterLightingOn);
  const lightingReflStrengthRef = useRef(lightingReflStrength);
  const shadowsOnRef = useRef(shadowsOn);
  const retroOnRef = useRef(retroOn);
  const retroPaletteRef = useRef(retroPalette);
  const retroPixelSizeRef = useRef(retroPixelSize);
  const retroDitherRef = useRef(retroDither);
  const retroScanlinesRef = useRef(retroScanlines);
  const waterGlowOnRef = useRef(waterGlowOn);
  const waterGlowColorRef = useRef(waterGlowColor);
  const waterGlowStrengthRef = useRef(waterGlowStrength);
  const waterGlowEveningOnlyRef = useRef(waterGlowEveningOnly);
  const envDaylightTintOnRef = useRef(envDaylightTintOn);
  const envDaylightTintStrengthRef = useRef(envDaylightTintStrength);
  const envDayNightAutoOnRef = useRef(envDayNightAutoOn);
  const envSunTintOnRef = useRef(envSunTintOn);
  // SOLTONING overlay over the flat DOM backdrop image, restyled per frame.
  const backdropSunTintRef = useRef<HTMLDivElement | null>(null);
  // LJUD is the master switch for the fireworks' own sound too.
  const fireworksAudioOnRef = useRef(audioOn);
  // LJUSSLINGOR are kept per scene (see apps/string-lights/stringLights.ts).
  const stringLightsSceneRef = useRef(sceneId);
  useEffect(() => {
    stringLightsSceneRef.current = sceneId;
  }, [sceneId]);
  // One settings-slice ref per app (apps/<id>/settings.ts), read by the
  // render loop and refreshed after every render.
  const snowSettingsRef = useRef(snow.values);
  snowSettingsRef.current = snow.values;
  const windSettings: WindSettings = {
    winds,
    windWavesOn,
    windWaveStrength,
    windSwayOn,
    windSwayStrength,
    windCurrentOn,
    windCurrentStrength,
    windSoundOn,
    windSoundVolume,
    windAltitudeAudioOn,
    windUnderwaterOn,
    windUnderwaterLevel,
    windSoundSpeed,
    windSoundPitch,
    windKeepWaterSound,
    windSoundSource,
  };
  const windSettingsRef = useRef(windSettings);
  windSettingsRef.current = windSettings;
  // The recorded wind the settings pick: the selected track's url, or the
  // stock recording for "" or an id that isn't offered anymore.
  const windSoundUrl = useMemo(
    () => resolveWindTrack(appSounds, windSoundSource)?.url ?? "",
    [appSounds, windSoundSource],
  );
  const windSoundUrlRef = useRef(windSoundUrl);
  windSoundUrlRef.current = windSoundUrl;
  const openDriftSettingsRef = useRef(openDrift.values);
  openDriftSettingsRef.current = openDrift.values;
  const streamifySettingsRef = useRef(streamify.values);
  streamifySettingsRef.current = streamify.values;
  // HUD state for the exit buttons: inside a whirlpool's reach / carried by a
  // stream. The runtime owns the truth; the physics step mirrors changes here.
  const [streamifyStatus, setStreamifyStatus] = useState({ whirlpool: false, stream: false });
  const streamifyStatusRef = useRef(streamifyStatus);
  const streamifyRtRef = useRef<StreamifyRuntime | null>(null);
  const roamingSettingsRef = useRef(roaming.values);
  roamingSettingsRef.current = roaming.values;
  const gamepadSettingsRef = useRef(gamepad.values);
  gamepadSettingsRef.current = gamepad.values;
  const voiceSettingsRef = useRef(voice.values);
  voiceSettingsRef.current = voice.values;
  const rainSettingsRef = useRef(rain.values);
  rainSettingsRef.current = rain.values;
  const confettiSettingsRef = useRef(confetti.values);
  confettiSettingsRef.current = confetti.values;
  const fireworksSettingsRef = useRef(fireworks.values);
  fireworksSettingsRef.current = fireworks.values;
  const neonSettingsRef = useRef(neon.values);
  neonSettingsRef.current = neon.values;
  const hoodSettingsRef = useRef(hood.values);
  hoodSettingsRef.current = hood.values;
  // NORRSKEN (apps/aurora): its settings slice, read by the render loop.
  const auroraSettingsRef = useRef<AuroraSettings>(aurora.values);
  // UNDERVATTENDIS settings, read by the render loop every frame.
  const underwaterFogSettingsRef = useRef(underwaterFog.values);
  underwaterFogSettingsRef.current = underwaterFog.values;
  const underwaterFogElRef = useRef<HTMLDivElement | null>(null);

  // A full snapshot of every settings-dialog field, in the exact Persisted
  // shape saved to localStorage below — also reused by the preset save/
  // export feature (see exportSettingsFile/savePresetAs) so there's only one
  // place that enumerates every field.
  const buildPersistedSnapshot = (): Persisted => ({
    ...roaming.values,
    ...gamepad.values,
    ...voice.values,
    ...pip.values,
    ...theremin.values,
    ...synth.values,
    ...chords.values,
    ...hum.values,
    ...bodymin.values,
    waveAmp,
    decorations: deco.decorations,
    timeOfDay,
    waveSpeed,
    waveFreq,
    waveTravel,
    bobSpeed,
    buoyAmp,
    heightOffset,
    submergeAmp,
    floatLift,
    waveAnticipation,
    camOffX,
    camOffY,
    camOffZ,
    audioOn,
    audioVol,
    audioSyncSpeed,
    audioSpatial,
    waterSoundIdx,
    waterColorIdx,
    customWaterTypes,
    waterOpacity,
    waterMaterialTintColor,
    waterMaterialTintOpacity,
    waterColorAlpha,
    waveBgCustomColor,
    waveBgOpacity,
    foamAmount,
    foamCoverage,
    foamScale,
    foamColor,
    detailWaves,
    detailScale,
    waterHue,
    waterSat,
    waterBright,
    surfBright,
    surfSat,
    turbidity,
    bottomIdx,
    leanEnabled,
    gogglesOn,
    gogglesBlur,
    gogglesLoop,
    gogglesIntensity,
    gogglesFpsCap,
    hoodOn,
    hoodLayer1Details,
    hoodHeight,
    hoodOpening,
    hoodColor,
    hoodMetallic,
    hoodMotion,
    hoodLowerOn,
    hoodLowerHeight,
    hoodZipperOn,
    hoodWaterOn,
    hoodWaterLevel,
    hoodOpeningWidth,
    hoodDrop,
    hoodWeight,
    hoodWrinkles,
    hoodDarkness,
    hoodRoundness,
    hoodStyle,
    hoodPuffSize,
    hoodPuffHeight,
    hoodCuffOn,
    hoodCuffHeight,
    hoodCuffSize,
    hoodDripAmount,
    hoodDripGrow,
    hoodReal3d,
    hoodMeshResolution,
    hoodSeparate,
    hoodWaterTint,
    hoodDripping,
    hoodPullBack,
    hoodNeckBack,
    hoodLengthOn,
    hoodLength,
    hoodPuff3d,
    hoodLayer1On,
    hoodFloatThreshold,
    hoodRotateHead,
    hoodSuitColor,
    hoodSuitLeg,
    hoodClothesBuoyancy,
    hoodZipperOpen,
    hoodFloating,
    hoodTopPart,
    hoodCollarUp,
    hoodViewShadow,
    hoodCuffCustom,
    hoodCuffColor,
    hoodCuffMetallic,
    hoodCuffMaterial,
    hoodHanging,
    hoodWaterCalm,
    hoodCuffTop,
    hoodZipperFixed,
    hoodZipperPullOut,
    hoodReflectLight,
    hoodPuffThickness,
    hoodPuffInflate,
    hoodExtraLayers,
    targetFps,
    resolutionScale,
    lowGraphicsMode,
    regularWaves,
    realisticWaves,
    dyingWave,
    dyingWaveAmp,
    dyingWaveSpeed,
    swellAmp,
    swellSpeed,
    randomizeWaves,
    wavePreset,
    regularCross,
    standingWaves,
    sloshWaves,
    regularPeriod,
    wavePeak,
    waveHighQuality,
    backdropIdx,
    wakeLock,
    camFov,
    camNear,
    camFar,
    waveDir,
    floorDepth,
    floorTexture,
    floorLighting,
    floorCloudsAnimated,
    depthSineOn,
    depthSineAmp,
    depthSineFreq,
    depthSineSpeed,
    depthSineInterval,
    depthSinePeak,
    depthSineWaveform,
    waterLevelOffset: depthDriftRef.current,
    depthDriftSpeed,
    depthDriftSineOn,
    depthDriftSineAmp,
    depthDriftSineSpeed,
    depthDriftSinePhase,
    hideWater,
    midCloudsOn,
    midCloudsHeight,
    skyCloudsOn,
    skyCloudsAltitude,
    ...clouds3d.values,
    bottomCloudsScale,
    skyCloudsScale,
    cloudFadeSpeed,
    skyPuffsOn,
    skyPuffsCount,
    skyPuffsSize,
    skyPuffsFreq,
    skyPuffsOpacity,
    swayAmp,
    swaySpeed,
    swayBias,
    syncWaveWithSway,
    surgeAmp,
    surgeSpeed,
    surgeRotationMode,
    surgeRotationSpeed,
    winds,
    windWavesOn,
    windWaveStrength,
    windSwayOn,
    windSwayStrength,
    windCurrentOn,
    windCurrentStrength,
    windSoundOn,
    windSoundVolume,
    windAltitudeAudioOn,
    windUnderwaterOn,
    windUnderwaterLevel,
    windSoundSpeed,
    windSoundPitch,
    windKeepWaterSound,
    windSoundSource,
    openDriftOn,
    openDriftCurve,
    openDriftRadius,
    openDriftCycleSpeed,
    openDriftMagnitude,
    openDriftDirection,
    ...streamify.values,
    ...airResistance.values,
    ...playerV2.values,
    ...cameraViews.values,
    ...backdrop3d.values,
    ...sceneTransform.values,
    ...collision.values,
    ...whirlpoolClear.values,
    ...sceneMap.values,
    worldBoundaryOn,
    worldBoundarySize,
    worldBoundaryHeight,
    worldBoundaryYExtend,
    waterFullWorld,
    liveMode,
    sceneId,
    spawnLocationId,
    envId,
    envEra,
    envTime,
    timeTravelBaseMs,
    timeTravelSetAtMs,
    timeSeasonalSync,
    clockOn,
    surfaceId,
    reflStrength,
    bottomColor,
    sphereMaterial,
    waterCloudsOn,
    sphereStrength,
    raytracedMaterial,
    raytracedStrength,
    trochoid,
    heaveSkew,
    causticsOn,
    chromaticAberrationOn,
    chromaticAberrationAmount,
    betterLightingOn,
    lightingReflStrength,
    shadowsOn,
    retroOn,
    retroPalette,
    retroPixelSize,
    retroDither,
    retroScanlines,
    ...analogTv.values,
    ...waveShape.values,
    waterGlowOn,
    waterGlowColor,
    waterGlowStrength,
    waterGlowEveningOnly,
    envDaylightTintOn,
    envDaylightTintStrength,
    envDayNightAutoOn,
    envSunTintOn,
    dayNightClockSpeed,
    dayNightTimelineColor,
    dayNightLiveColor,
    skyLook,
    snowOn,
    snowAmount,
    snowIntensity,
    snowCoverOn,
    snowCoverStrength,
    rainOn,
    rainAmount,
    rainIntensity,
    rainDropLength,
    rainDropSize,
    rainOpacity,
    rainColor,
    rainSplashesOn,
    rainSoundOn,
    rainVolume,
    snowGrayBackdropOn,
    confettiOn,
    confettiAmount,
    confettiIntensity,
    confettiPalette,
    confettiFlutter,
    fireworksOn,
    fireworksIntensity,
    fireworksRate,
    fireworksDistance,
    fireworksLightsOn,
    fireworksLightStrength,
    fireworksSoundOn,
    fireworksVolume,
    neonOn,
    neonMode,
    neonPrimary,
    neonSecondary,
    neonTint,
    neonTintAmount,
    neonEdgeFilter,
    neonStrength,
    neonWidth,
    neonFrequency,
    neonAccentColor,
    neonGlowFollow,
    auroraOn,
    auroraIntensity,
    auroraAmount,
    auroraSpeed,
    auroraHeight,
    auroraPalette,
    auroraColorMain,
    auroraColorTop,
    auroraDaylightOn,
    underwaterFogOn,
    underwaterFogColor,
    underwaterFogOpacity,
    underwaterFogWaterColorAuto,
    underwaterFogWaterColor,
    underwaterFogWaterOpacity,
    underwaterFogIntensity,
    underwaterFogSpread,
    underwaterFogCurve,
    underwaterFogFeather,
    underwaterFogDistance,
    underwaterFogOffset,
    underwaterFogSubmergedOnly,
    underwaterFogBlend,
    cameraMode,
    noclipSpeed,
    noclipFallRiseSpeed,
    noclipVertEaseTime,
    bodyflightAirflow,
    bodyflightGravity,
    bodyflightHoverHeight,
    swingPositionY,
    swingIntensity,
    swingSpeed,
    swingForwardAngle,
    swingBackwardAngle,
    swingLeftAngle,
    swingRightAngle,
    swingForwardPace,
    swingBackwardPace,
    swingLeftPace,
    swingRightPace,
    swingMirror,
    swingCameraTilt,
    swingXFactor,
    swingHeight,
    swingPreset,
    swingYWaveform,
    swingHook,
    swingCordColor,
    swingCordThickness,
    swingCordSoftness,
    freakOutOn,
    freakOutSwingAxis,
    freakOutSwingAngle,
    freakOutSwingAxis2,
    freakOutSwingAngle2,
    freakOutSwingSpeed,
    freakOutSwingLength,
    freakOutRingRadius,
    freakOutRotationOn,
    freakOutRotationAxis,
    freakOutRotationSpeed,
    freakOutRotationPeakSpeed,
    freakOutRotationRecovery,
    freakOutRotationOscillate,
    freakOutRotationOscillateSpeed,
    freakOutRotationOscillateEveryOther,
    freakOutRotationKickOn,
    freakOutRotationKick,
    freakOutFloatYOffset,
    freakOutOverlayOn,
    freakOutRotationDirection,
    freakOutViewFixedHeading,
    freakOutShowArm,
    freakOutShowFrame,
    freakOutShowTopRing,
    freakOutShowHub,
    freakOutRingLevel,
    freakOutSeatsOn,
    freakOutSeatCount,
    freakOutCameraSeat,
    freakOutSeatPostLength,
    freakOutSeatColor,
    freakOutRingColor,
    freakOutPostColor,
    freakOutArmColor,
    freakOutFrameColor,
    swingKeepSpeed,
    swingKeepSpeedRefHeight,
    tornadoOn,
    tornadoRadius,
    tornadoSpeed,
    tornadoDirection,
    tornadoOpening,
    tornadoCenterDepth,
    tornadoCameraBehavior,
    tornadoCenterLift,
    tornadoAutoResetOn,
    tornadoAutoResetDelay,
    tornadoFollowCenter,
    tornadoCloudOn,
    tornadoCloudYOffset,
    tornadoSequenceOn,
    tornadoSequenceDragSpeed,
    tornadoSequenceDragDuration,
    tornadoSequenceStayDuration,
    tornadoSequenceExitMode,
    tornadoSequenceExitSpeed,
    tornadoSequenceLiftHeight,
    tornadoSequencePauseDuration,
    intervalSessionOn,
    intervalDuration,
    intervalSessionType,
    intervalCount,
    intervalShowStats,
    intervalIncludeFloat,
    intervalIncludeSwing,
    surfaceArea,
    torusRingsOn,
    torusRadius,
    torusTube,
    torusScale,
    torusOpacity,
    torusTextureIdx,
    torusCellSize,
    torusVerticalSpacing,
    torusVerticalCount,
    torusViewDistance,
    torusFadeDistance,
  });

  // Persist settings to localStorage whenever they change (SSR-safe,
  // hydration-safe). Debounced and run in an idle gap: some settings change
  // on a timer (TIMEOFDAY follows the clock every second with seasonal
  // sync, NIVÅ DRIFT every 100 ms with DRIFT SINUS), and a synchronous
  // stringify + setItem of the whole snapshot on each of those was a
  // recurring main-thread hitch. Flushed on hide/pagehide/unmount so
  // nothing is lost.
  const buildPersistedSnapshotRef = useRef(buildPersistedSnapshot);
  buildPersistedSnapshotRef.current = buildPersistedSnapshot;
  const [settingsSaver] = useState(() => onIdle(1000));
  useEffect(() => {
    const flush = () => settingsSaver.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [settingsSaver]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    settingsSaver.schedule(() => {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(buildPersistedSnapshotRef.current()),
        );
      } catch {
        /* quota or privacy mode — ignore */
      }
    }, 300);
  }, [
    analogTv.values,
    waveShape.values,
    roaming.values,
    gamepad.values,
    voice.values,
    pip.values,
    theremin.values,
    synth.values,
    chords.values,
    hum.values,
    bodymin.values,
    waveAmp,
    deco.decorations,
    timeOfDay,
    waveSpeed,
    waveFreq,
    waveTravel,
    bobSpeed,
    buoyAmp,
    heightOffset,
    submergeAmp,
    floatLift,
    waveAnticipation,
    camOffX,
    camOffY,
    camOffZ,
    audioOn,
    audioVol,
    audioSyncSpeed,
    audioSpatial,
    waterSoundIdx,
    waterColorIdx,
    customWaterTypes,
    waterOpacity,
    waterMaterialTintColor,
    waterMaterialTintOpacity,
    waterColorAlpha,
    waveBgCustomColor,
    waveBgOpacity,
    foamAmount,
    foamCoverage,
    foamScale,
    foamColor,
    detailWaves,
    detailScale,
    waterHue,
    waterSat,
    waterBright,
    surfBright,
    surfSat,
    turbidity,
    bottomIdx,
    leanEnabled,
    gogglesOn,
    gogglesBlur,
    gogglesLoop,
    gogglesIntensity,
    gogglesFpsCap,
    hoodOn,
    hoodLayer1Details,
    hoodHeight,
    hoodOpening,
    hoodColor,
    hoodMetallic,
    hoodMotion,
    hoodLowerOn,
    hoodLowerHeight,
    hoodZipperOn,
    hoodWaterOn,
    hoodWaterLevel,
    hoodOpeningWidth,
    hoodDrop,
    hoodWeight,
    hoodWrinkles,
    hoodDarkness,
    hoodRoundness,
    hoodStyle,
    hoodPuffSize,
    hoodPuffHeight,
    hoodCuffOn,
    hoodCuffHeight,
    hoodCuffSize,
    hoodDripAmount,
    hoodDripGrow,
    hoodReal3d,
    hoodMeshResolution,
    hoodSeparate,
    hoodWaterTint,
    hoodDripping,
    hoodPullBack,
    hoodNeckBack,
    hoodLengthOn,
    hoodLength,
    hoodPuff3d,
    hoodLayer1On,
    hoodFloatThreshold,
    hoodRotateHead,
    hoodSuitColor,
    hoodSuitLeg,
    hoodClothesBuoyancy,
    hoodZipperOpen,
    hoodFloating,
    hoodTopPart,
    hoodCollarUp,
    hoodViewShadow,
    hoodCuffCustom,
    hoodCuffColor,
    hoodCuffMetallic,
    hoodCuffMaterial,
    hoodHanging,
    hoodWaterCalm,
    hoodCuffTop,
    hoodZipperFixed,
    hoodZipperPullOut,
    hoodReflectLight,
    hoodPuffThickness,
    hoodPuffInflate,
    hoodExtraLayers,
    targetFps,
    resolutionScale,
    lowGraphicsMode,
    regularWaves,
    realisticWaves,
    dyingWave,
    dyingWaveAmp,
    dyingWaveSpeed,
    swellAmp,
    swellSpeed,
    randomizeWaves,
    wavePreset,
    regularCross,
    standingWaves,
    sloshWaves,
    regularPeriod,
    wavePeak,
    waveHighQuality,
    backdropIdx,
    wakeLock,
    camFov,
    camNear,
    camFar,
    waveDir,
    floorDepth,
    floorTexture,
    floorLighting,
    floorCloudsAnimated,
    depthSineOn,
    depthSineAmp,
    depthSineFreq,
    depthSineSpeed,
    depthSineInterval,
    depthSinePeak,
    depthSineWaveform,
    depthDriftSpeed,
    depthDriftSineOn,
    depthDriftSineAmp,
    depthDriftSineSpeed,
    depthDriftSinePhase,
    hideWater,
    midCloudsOn,
    midCloudsHeight,
    skyCloudsOn,
    skyCloudsAltitude,
    clouds3d.values,
    bottomCloudsScale,
    skyCloudsScale,
    cloudFadeSpeed,
    skyPuffsOn,
    skyPuffsCount,
    skyPuffsSize,
    skyPuffsFreq,
    skyPuffsOpacity,
    swayAmp,
    swaySpeed,
    swayBias,
    syncWaveWithSway,
    surgeAmp,
    surgeSpeed,
    surgeRotationMode,
    surgeRotationSpeed,
    winds,
    windWavesOn,
    windWaveStrength,
    windSwayOn,
    windSwayStrength,
    windCurrentOn,
    windCurrentStrength,
    windSoundOn,
    windSoundVolume,
    windAltitudeAudioOn,
    windUnderwaterOn,
    windUnderwaterLevel,
    windSoundSpeed,
    windSoundPitch,
    windKeepWaterSound,
    windSoundSource,
    openDriftOn,
    openDriftCurve,
    openDriftRadius,
    openDriftCycleSpeed,
    openDriftMagnitude,
    openDriftDirection,
    streamify.values,
    airResistance.values,
    playerV2.values,
    cameraViews.values,
    backdrop3d.values,
    sceneTransform.values,
    collision.values,
    whirlpoolClear.values,
    sceneMap.values,
    worldBoundaryOn,
    worldBoundarySize,
    worldBoundaryHeight,
    worldBoundaryYExtend,
    waterFullWorld,
    liveMode,
    sceneId,
    spawnLocationId,
    envId,
    envEra,
    envTime,
    timeTravelBaseMs,
    timeTravelSetAtMs,
    timeSeasonalSync,
    clockOn,
    surfaceId,
    reflStrength,
    bottomColor,
    sphereMaterial,
    waterCloudsOn,
    sphereStrength,
    raytracedMaterial,
    raytracedStrength,
    trochoid,
    heaveSkew,
    causticsOn,
    chromaticAberrationOn,
    chromaticAberrationAmount,
    betterLightingOn,
    lightingReflStrength,
    shadowsOn,
    retroOn,
    retroPalette,
    retroPixelSize,
    retroDither,
    retroScanlines,
    waterGlowOn,
    waterGlowColor,
    waterGlowStrength,
    waterGlowEveningOnly,
    envDaylightTintOn,
    envDaylightTintStrength,
    envDayNightAutoOn,
    envSunTintOn,
    dayNightClockSpeed,
    dayNightTimelineColor,
    dayNightLiveColor,
    skyLook,
    snowOn,
    snowAmount,
    snowIntensity,
    snowCoverOn,
    snowCoverStrength,
    rainOn,
    rainAmount,
    rainIntensity,
    rainDropLength,
    rainDropSize,
    rainOpacity,
    rainColor,
    rainSplashesOn,
    rainSoundOn,
    rainVolume,
    snowGrayBackdropOn,
    confettiOn,
    confettiAmount,
    confettiIntensity,
    confettiPalette,
    confettiFlutter,
    fireworksOn,
    fireworksIntensity,
    fireworksRate,
    fireworksDistance,
    fireworksLightsOn,
    fireworksLightStrength,
    fireworksSoundOn,
    fireworksVolume,
    neonOn,
    neonMode,
    neonPrimary,
    neonSecondary,
    neonTint,
    neonTintAmount,
    neonEdgeFilter,
    neonStrength,
    neonWidth,
    neonFrequency,
    neonAccentColor,
    neonGlowFollow,
    auroraOn,
    auroraIntensity,
    auroraAmount,
    auroraSpeed,
    auroraHeight,
    auroraPalette,
    auroraColorMain,
    auroraColorTop,
    auroraDaylightOn,
    underwaterFogOn,
    underwaterFogColor,
    underwaterFogOpacity,
    underwaterFogWaterColorAuto,
    underwaterFogWaterColor,
    underwaterFogWaterOpacity,
    underwaterFogIntensity,
    underwaterFogSpread,
    underwaterFogCurve,
    underwaterFogFeather,
    underwaterFogDistance,
    underwaterFogOffset,
    underwaterFogSubmergedOnly,
    underwaterFogBlend,
    cameraMode,
    noclipSpeed,
    noclipFallRiseSpeed,
    noclipVertEaseTime,
    bodyflightAirflow,
    bodyflightGravity,
    bodyflightHoverHeight,
    swingPositionY,
    swingIntensity,
    swingSpeed,
    swingForwardAngle,
    swingBackwardAngle,
    swingLeftAngle,
    swingRightAngle,
    swingForwardPace,
    swingBackwardPace,
    swingLeftPace,
    swingRightPace,
    swingMirror,
    swingCameraTilt,
    swingXFactor,
    swingHeight,
    swingPreset,
    swingYWaveform,
    swingHook,
    swingCordColor,
    swingCordThickness,
    swingCordSoftness,
    freakOutOn,
    freakOutSwingAxis,
    freakOutSwingAngle,
    freakOutSwingAxis2,
    freakOutSwingAngle2,
    freakOutSwingSpeed,
    freakOutSwingLength,
    freakOutRingRadius,
    freakOutRotationOn,
    freakOutRotationAxis,
    freakOutRotationSpeed,
    freakOutRotationPeakSpeed,
    freakOutRotationRecovery,
    freakOutRotationOscillate,
    freakOutRotationOscillateSpeed,
    freakOutRotationOscillateEveryOther,
    freakOutRotationKickOn,
    freakOutRotationKick,
    freakOutFloatYOffset,
    freakOutOverlayOn,
    freakOutRotationDirection,
    freakOutViewFixedHeading,
    freakOutShowArm,
    freakOutShowFrame,
    freakOutShowTopRing,
    freakOutShowHub,
    freakOutRingLevel,
    freakOutSeatsOn,
    freakOutSeatCount,
    freakOutCameraSeat,
    freakOutSeatPostLength,
    freakOutSeatColor,
    freakOutRingColor,
    freakOutPostColor,
    freakOutArmColor,
    freakOutFrameColor,
    swingKeepSpeed,
    swingKeepSpeedRefHeight,
    tornadoOn,
    tornadoRadius,
    tornadoSpeed,
    tornadoDirection,
    tornadoOpening,
    tornadoCenterDepth,
    tornadoCameraBehavior,
    tornadoCenterLift,
    tornadoAutoResetOn,
    tornadoAutoResetDelay,
    tornadoFollowCenter,
    tornadoCloudOn,
    tornadoCloudYOffset,
    tornadoSequenceOn,
    tornadoSequenceDragSpeed,
    tornadoSequenceDragDuration,
    tornadoSequenceStayDuration,
    tornadoSequenceExitMode,
    tornadoSequenceExitSpeed,
    tornadoSequenceLiftHeight,
    tornadoSequencePauseDuration,
    intervalSessionOn,
    intervalDuration,
    intervalSessionType,
    intervalCount,
    intervalShowStats,
    intervalIncludeFloat,
    intervalIncludeSwing,
    surfaceArea,
    torusRingsOn,
    torusRadius,
    torusTube,
    torusScale,
    torusOpacity,
    torusTextureIdx,
    torusCellSize,
    torusVerticalSpacing,
    torusVerticalCount,
    torusViewDistance,
    torusFadeDistance,
  ]);
  // "web" is the original Web Audio graph (used in the browser/PWA, and as a
  // fallback on native for sources AmbientAudio can't play — see
  // resolveNativeAudioSource). "native" hands playback to AmbientAudioPlugin
  // (android/.../AmbientAudioPlugin.java) so it survives audio-focus loss,
  // which Chromium's WebView doesn't let this Web Audio graph do — see
  // src/lib/ambientAudio.ts.
  const audioRef = useRef<
    | {
        kind: "web";
        ctx: AudioContext;
        el: HTMLAudioElement;
        master: GainNode;
        depthGain: GainNode;
        lp: BiquadFilterNode;
      }
    | { kind: "native" }
    | null
  >(null);
  // Throttles AmbientAudio.setDepth() native-bridge calls — the depth-sync
  // block below runs once per animation frame (~60Hz), which the Web Audio
  // path handles fine (setTargetAtTime is just scheduling on the audio
  // thread), but a JS↔native Capacitor bridge call at that rate is wasteful;
  // it only needs to keep up with setTargetAtTime's own ~120-150ms ramp.
  const lastNativeDepthSyncMsRef = useRef(0);

  // Live values consumed inside the RAF loop.
  // ampRef / speedRef are the WAVE height and speed the frame actually uses:
  // the dials (waveAmpBaseRef / waveSpeedBaseRef) times ROAMING's MOVEMENT
  // WAVES multipliers, applied at the top of every frame.
  const waveAmpBaseRef = useRef(waveAmp);
  const waveSpeedBaseRef = useRef(waveSpeed);
  const ampRef = useRef(waveAmp);
  const todRef = useRef(timeOfDay);
  const speedRef = useRef(waveSpeed);
  // FREKVENS with FÄRDFART folded in (effectiveWaveFreq), and ROAMING's
  // travel multiplier on top; recomputed at the top of every frame.
  const waveFreqBaseRef = useRef(waveFreq);
  const waveTravelBaseRef = useRef(waveTravel);
  const freqRef = useRef(effectiveWaveFreq(waveFreq, waveTravel));
  const bobSpeedRef = useRef(bobSpeed);
  const buoyRef = useRef(buoyAmp);
  const heightRef = useRef(heightOffset);
  const submergeRef = useRef(submergeAmp);
  const floatLiftRef = useRef(floatLift);
  const waveAnticipationRef = useRef(waveAnticipation);
  const camOffXRef = useRef(camOffX);
  const camOffYRef = useRef(camOffY);
  const camOffZRef = useRef(camOffZ);
  const stickRef = useRef({ x: 0, y: 0 });
  // y is only driven in noclip mode (free vertical flight); float/swing
  // modes derive height from the wave spring / pendulum instead.
  const posRef = useRef({
    x: initialCameraPose?.x ?? 0,
    y: initialCameraPose?.y ?? 0,
    z: initialCameraPose?.z ?? 0,
  });
  const camYRef = useRef<number | null>(null);
  const camVYRef = useRef(0);
  const vertStickRef = useRef({ x: 0, y: 0 });
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const noclipSpeedRef = useRef(noclipSpeed);
  const noclipFallRiseSpeedRef = useRef(noclipFallRiseSpeed);
  const noclipVertEaseTimeRef = useRef(noclipVertEaseTime);
  const bodyflightAirflowRef = useRef(bodyflightAirflow);
  const bodyflightGravityRef = useRef(bodyflightGravity);
  const bodyflightHoverHeightRef = useRef(bodyflightHoverHeight);
  const bodyStickRef = useRef(bodyStick);
  // BODYFLIGHT's live state: vertical velocity (m/s), horizontal velocity
  // (eased toward NAV/STRÖM/bank so the body glides rather than snaps), the
  // eased posture (0 flat .. 1 upright) and the view's bank angle (rad).
  const bodyflightVelYRef = useRef(0);
  const bodyflightVelXZRef = useRef({ x: 0, z: 0 });
  const bodyflightPostureRef = useRef(0);
  const bodyflightRollRef = useRef(0);
  const noclipHeaveOnRef = useRef(noclipHeaveOn);
  const noclipSwayOnRef = useRef(noclipSwayOn);
  // Ambient noclip heave's own eased vertical offset (m), additive on top of
  // posRef.current.y — see noclipVertVelRef above for the fall/rise rate this
  // is analogous to.
  const noclipHeaveOffsetRef = useRef(0);
  const swingPositionYRef = useRef(swingPositionY);
  const swingIntensityRef = useRef(swingIntensity);
  const swingSpeedRef = useRef(swingSpeed);
  const swingForwardAngleRef = useRef(swingForwardAngle);
  const swingBackwardAngleRef = useRef(swingBackwardAngle);
  const swingLeftAngleRef = useRef(swingLeftAngle);
  const swingRightAngleRef = useRef(swingRightAngle);
  const swingForwardPaceRef = useRef(swingForwardPace);
  const swingBackwardPaceRef = useRef(swingBackwardPace);
  const swingLeftPaceRef = useRef(swingLeftPace);
  const swingRightPaceRef = useRef(swingRightPace);
  const swingCameraTiltRef = useRef(swingCameraTilt);
  // Accumulated pendulum phase (radians): integrated from omega each frame
  // instead of t * omega, so changing GUNGA HASTIGHET/INTENSITET mid-swing
  // never makes the pendulum jump.
  const swingPhaseRef = useRef(0);
  // Lift/fall (vertical) phase: always the plain shared tempo, so the
  // per-direction paces never speed up or slow down the rise and fall.
  const swingLiftPhaseRef = useRef(0);
  // Sideways (left/right) phase, a quarter turn ahead of swingPhaseRef so
  // equal paces reproduce the old cos(phase) side motion.
  const swingSidePhaseRef = useRef(Math.PI / 2);
  const swingXFactorRef = useRef(swingXFactor);
  const swingHeightRef = useRef(swingHeight);
  const swingYWaveformRef = useRef(swingYWaveform);
  const swingHookRef = useRef(swingHook);
  const swingCordColorRef = useRef(swingCordColor);
  const swingCordThicknessRef = useRef(swingCordThickness);
  const swingCordSoftnessRef = useRef(swingCordSoftness);
  const swingPadRef = useRef(swingPad);
  const swingCordActiveRef = useRef(false);
  const swingCordHookRef = useRef(new THREE.Vector3());
  // Cached lookup of the chosen hook object (re-resolved when the name or
  // the loaded model changes).
  const swingHookObjRef = useRef<{
    name: string;
    model: THREE.Object3D | null;
    obj: THREE.Object3D | null;
  }>({
    name: "",
    model: null,
    obj: null,
  });
  const freakOutOnRef = useRef(freakOutOn);
  const freakOutSwingAxisRef = useRef(freakOutSwingAxis);
  const freakOutSwingAngleRef = useRef(freakOutSwingAngle);
  const freakOutSwingAxis2Ref = useRef(freakOutSwingAxis2);
  const freakOutSwingAngle2Ref = useRef(freakOutSwingAngle2);
  const freakOutSwingSpeedRef = useRef(freakOutSwingSpeed);
  const freakOutSwingLengthRef = useRef(freakOutSwingLength);
  const freakOutRingRadiusRef = useRef(freakOutRingRadius);
  const freakOutRotationOnRef = useRef(freakOutRotationOn);
  const freakOutRotationAxisRef = useRef(freakOutRotationAxis);
  const freakOutRotationSpeedRef = useRef(freakOutRotationSpeed);
  const freakOutRotationPeakSpeedRef = useRef(freakOutRotationPeakSpeed);
  const freakOutRotationRecoveryRef = useRef(freakOutRotationRecovery);
  const freakOutRotationOscillateRef = useRef(freakOutRotationOscillate);
  const freakOutRotationOscillateSpeedRef = useRef(freakOutRotationOscillateSpeed);
  const freakOutRotationOscillateEveryOtherRef = useRef(freakOutRotationOscillateEveryOther);
  const freakOutRotationKickOnRef = useRef(freakOutRotationKickOn);
  const freakOutRotationKickRef = useRef(freakOutRotationKick);
  const freakOutFloatYOffsetRef = useRef(freakOutFloatYOffset);
  // The lift actually applied (eases toward the float offset while RIDE
  // runs in SIMMARE, toward 0 otherwise).
  const freakOutLiftRef = useRef(0);
  // PEAK SPIN-UP: its strength as actually applied, eased toward the
  // setting (0 while off).
  const freakOutKickRef = useRef(0);
  const freakOutRotationDirectionRef = useRef(freakOutRotationDirection);
  const freakOutViewFixedHeadingRef = useRef(freakOutViewFixedHeading);
  const freakOutShowArmRef = useRef(freakOutShowArm);
  const freakOutShowFrameRef = useRef(freakOutShowFrame);
  const freakOutShowTopRingRef = useRef(freakOutShowTopRing);
  const freakOutShowHubRef = useRef(freakOutShowHub);
  const freakOutRingLevelRef = useRef(freakOutRingLevel);
  const freakOutSeatsOnRef = useRef(freakOutSeatsOn);
  const freakOutSeatCountRef = useRef(freakOutSeatCount);
  const freakOutCameraSeatRef = useRef(freakOutCameraSeat);
  const freakOutSeatPostLengthRef = useRef(freakOutSeatPostLength);
  const freakOutSeatColorRef = useRef(freakOutSeatColor);
  const freakOutRingColorRef = useRef(freakOutRingColor);
  const freakOutPostColorRef = useRef(freakOutPostColor);
  const freakOutArmColorRef = useRef(freakOutArmColor);
  const freakOutFrameColorRef = useRef(freakOutFrameColor);
  // The angle round the ring of the seat the view currently rides in,
  // eased toward the chosen seat so switching seats glides along the ring.
  const freakOutSeatAngleRef = useRef(0);
  // FREAK OUT + TORNADO chair swing: how far the seats have swung out.
  const freakOutChairTiltRef = useRef(0);
  // FREAK OUT's own clocks (swing phase, ring spin angle, direction-
  // reversal phase) and 0..1 ease-in/out blends for the whole effect and
  // for the ring's spin, so toggling either never snaps the camera.
  const freakOutSwingPhaseRef = useRef(0);
  const freakOutRingAngleRef = useRef(0);
  // The ring's current spin rate (rad/s), which carries on under its own
  // momentum while the drive is let go at each turnaround.
  const freakOutRingSpinRef = useRef(0);
  const freakOutOscPhaseRef = useRef(0);
  const freakOutBlendRef = useRef(0);
  const freakOutRotBlendRef = useRef(0);
  // Linear 0..1 progress of the ride's ease in/out (freakOutBlendRef is
  // its smoothstep), and the camera heading captured the moment the ride
  // starts from rest, which every ride axis is relative to.
  const freakOutRampRef = useRef(0);
  const freakOutYawRef = useRef(0);
  const swingKeepSpeedRef = useRef(swingKeepSpeed);
  const swingKeepSpeedRefHeightRef = useRef(swingKeepSpeedRefHeight);
  // Set the instant swing mode is entered: captures where the camera actually
  // was (continuous with whatever mode came before) so the pendulum's y and
  // its horizontal arc offset can ease in from there instead of snapping
  // straight to the swing formula's value for the current clock phase.
  const swingBlendRef = useRef<{ fromY: number; startMs: number } | null>(null);
  // The pendulum's horizontal arc angle (theta, radians), recomputed every
  // frame regardless of cameraMode — see the unconditional block ahead of
  // the camMode branch in the RAF loop. theta === 0 is the bottom of the
  // arc (nearest the water); the interval-session driver watches this to
  // sync FRI<->GUNGA switches to that point instead of an arbitrary phase.
  const swingThetaRef = useRef(0);
  const surfaceAreaRef = useRef(surfaceArea);
  // Yaw captured the instant swing mode is entered, so the pendulum's
  // side-to-side arc stays perpendicular to whichever way you were already
  // facing instead of snapping to a fixed world axis.
  const swingYawRef = useRef(0);
  const swayPosRef = useRef({ x: 0, z: 0 });
  const swayVelRef = useRef({ x: 0, z: 0 });
  // SURGE's own spring-damped position offset — same integrator shape as
  // swayPosRef/swayVelRef above, just driven by an independent oscillator
  // (surgeAngleRef/t below) instead of the wave's heave signal.
  const surgePosRef = useRef({ x: 0, z: 0 });
  const surgeVelRef = useRef({ x: 0, z: 0 });
  const waterColorRef = useRef(waterColorIdx);
  const customWaterTypesRef = useRef(customWaterTypes);
  const waterOpacityRef = useRef(waterOpacity);
  const waterMaterialTintColorRef = useRef(waterMaterialTintColor);
  const waterMaterialTintOpacityRef = useRef(waterMaterialTintOpacity);
  const waterColorAlphaRef = useRef(waterColorAlpha);
  const waveBgCustomColorRef = useRef(waveBgCustomColor);
  const waveBgOpacityRef = useRef(waveBgOpacity);
  const foamAmountRef = useRef(foamAmount);
  const foamCoverageRef = useRef(foamCoverage);
  const foamScaleRef = useRef(foamScale);
  const foamColorRef = useRef(foamColor);
  const detailWavesRef = useRef(detailWaves);
  const detailScaleRef = useRef(detailScale);
  const waterHueRef = useRef(waterHue);
  const waterSatRef = useRef(waterSat);
  const waterBrightRef = useRef(waterBright);
  const surfBrightRef = useRef(surfBright);
  const surfSatRef = useRef(surfSat);
  const turbidityRef = useRef(turbidity);
  const bottomIdxRef = useRef(bottomIdx);
  const leanRef = useRef(leanEnabled);
  const regularRef = useRef(regularWaves);
  const realisticRef = useRef(realisticWaves);
  const dyingRef = useRef(dyingWave);
  const dyingAmpRef = useRef(dyingWaveAmp);
  const dyingSpeedRef = useRef(dyingWaveSpeed);
  const swellAmpRef = useRef(swellAmp);
  const swellSpeedRef = useRef(swellSpeed);
  const regularCrossRef = useRef(regularCross);
  const standingRef = useRef(standingWaves);
  const sloshRef = useRef(sloshWaves);
  const regularPeriodRef = useRef(regularPeriod);
  const wavePeakRef = useRef(wavePeak);
  const waveHighQualityRef = useRef(waveHighQuality);
  const backdropRef = useRef(backdropIdx);
  const wakeLockRef = useRef(wakeLock);
  const audioSpatialRef = useRef(audioSpatial);
  const rotStickRef = useRef({ x: 0, y: 0 });
  const lookSpinStickRef = useRef({ x: 0, y: 0 });
  // The real, fixed-in-world direction STRÖM/SVAJ represent, set relative to
  // the look angle at the moment the pad is touched (see padToWorldXZ). The
  // pad's on-screen knob is re-derived from this every frame (worldXZToPad)
  // so it visually rotates to track the same real direction as you look
  // around, instead of the real direction silently rotating with the camera.
  const driftWorldRef = useRef({ x: 0, z: 0 });
  const swayWorldRef = useRef({ x: 0, z: 0 });
  // Same idea as driftWorldRef, for noclip's own DRIFT XZ dial.
  const noclipDriftWorldRef = useRef({ x: 0, z: 0 });
  // SURGE's real, fixed-in-world direction — same idea as driftWorldRef/
  // swayWorldRef above, but recomputed from surgeAngleRef every frame
  // instead of only on user input, since surgeRotationMode can keep turning
  // it (cw/ccw) or nudging it (random) on its own. Defaults to a concrete
  // bearing (not {0,0}) so raising SURGE AMOUNT alone already produces
  // visible motion before the direction is ever touched.
  const surgeWorldRef = useRef(isFirstStart ? { ...FIRST_START_SURGE_DIR } : { x: 0, z: 1 });
  // Current SURGE bearing in radians (atan2(x,z) convention, matching
  // worldXZBearing/bearingToWorldXZ) — the single source of truth for
  // surgeWorldRef's direction; see setSurgeBearing and the physics loop.
  const surgeAngleRef = useRef(
    isFirstStart ? Math.atan2(FIRST_START_SURGE_DIR.x, FIRST_START_SURGE_DIR.z) : 0,
  );
  // Smoothed angular-velocity accumulator (rad/s) driving surgeRotationMode
  // "random" — a damped random walk instead of raw per-frame jitter, so the
  // direction wanders the way a real current shifts instead of jittering.
  const surgeRandomAngVelRef = useRef(0);
  // Last pad-local coordinates pushed to the STRÖM/SVAJ knobs, so the render
  // loop only calls setState when the re-derived display value actually
  // moved (yaw changed) instead of every single frame.
  const driftDisplayRef = useRef({ x: 0, y: 0 });
  const waveDirDisplayRef = useRef({ x: 0, y: 0 });
  const swayDisplayRef = useRef({ x: 0, y: 0 });
  const noclipDriftDisplayRef = useRef({ x: 0, y: 0 });
  const surgeDisplayRef = useRef({ x: 0, y: 0 });
  const yawRef = useRef(initialCameraPose?.yaw ?? DEFAULT_START_YAW);
  const pitchRef = useRef(initialCameraPose?.pitch ?? 0);
  const prevSurfaceRef = useRef<number | null>(null);
  // Low-pass state for the buoyancy spring's anticipatory velocity estimate
  // — see its use in the animation loop below.
  const anticipVelSmoothRef = useRef(0);
  const camFovRef = useRef(camFov);
  // Read by the main render loop to cap GPU-expensive renderer.render()
  // calls to gogglesFpsCap while SIMGLASÖGON is on — see the animate()
  // closure below and GogglesOverlay's own matching cap.
  const gogglesOnRef = useRef(gogglesOn);
  const gogglesFpsCapRef = useRef(gogglesFpsCap);
  // HUVA, read every frame by animate().
  // General performance controls — read every frame by the animate() loop
  // below (targetFps: caps renderer.render() calls whenever SIMGLASÖGON is
  // off, mirroring gogglesFpsCapRef's cap for when it's on; resolutionScale:
  // multiplies the renderer's pixel ratio).
  const targetFpsRef = useRef(targetFps);
  const resolutionScaleRef = useRef(resolutionScale);
  // Read every frame by animate() (see lowEnd there) plus by the torus-ring
  // config effect and applyReflMix — forces every optional texture/live-
  // noise/extra-shading toggle off without touching their own state.
  const lowGraphicsModeRef = useRef(lowGraphicsMode);
  const camNearRef = useRef(camNear);
  const camFarRef = useRef(camFar);
  const waveDirRef = useRef(waveDir);
  const floorDepthRef = useRef(floorDepth);
  const floorTextureRef = useRef(floorTexture);
  const floorLightingRef = useRef(floorLighting);
  const floorCloudsAnimatedRef = useRef(floorCloudsAnimated);
  const tornadoOnRef = useRef(tornadoOn);
  const tornadoRadialSpeedRef = useRef(tornadoRadialSpeed);
  const tornadoRadiusRef = useRef(tornadoRadius);
  const tornadoSpeedRef = useRef(tornadoSpeed);
  const tornadoDirectionRef = useRef(tornadoDirection);
  const tornadoOpeningRef = useRef(tornadoOpening);
  const tornadoFollowCenterRef = useRef(tornadoFollowCenter);
  const tornadoCenterDepthRef = useRef(tornadoCenterDepth);
  const tornadoCameraBehaviorRef = useRef(tornadoCameraBehavior);
  const tornadoCenterLiftRef = useRef(tornadoCenterLift);
  const tornadoAutoResetOnRef = useRef(tornadoAutoResetOn);
  const tornadoAutoResetDelayRef = useRef(tornadoAutoResetDelay);
  // WHIRLPOOL CYCLE state (runtime only): "run" = the normal orbit (and
  // FOLLOW DOWN's pull in), "center" = the camera reached the center (or was
  // lifted into GUNGA) at sinceMs, "resetting" = easing back out to
  // tornadoRadius at SEQUENCE EXIT SPEED before the cycle starts over.
  // `lifted` = the whirlpool itself put the camera in GUNGA, so a reset
  // brings it back to FRI.
  const whirlpoolCycleRef = useRef<{
    phase: "run" | "center" | "resetting";
    sinceMs: number;
    lifted: boolean;
  }>({ phase: "run", sinceMs: 0, lifted: false });
  // Set right before a camera mode switch the whirlpool cycle makes itself,
  // so the mode effect keeps the live orbit radius (lift up and swing in the
  // middle, or come back down at the center) instead of snapping it out to
  // tornadoRadius.
  const keepTornadoRadiusOnModeSwitchRef = useRef(false);
  const tornadoSequenceOnRef = useRef(tornadoSequenceOn);
  const tornadoSequenceDragSpeedRef = useRef(tornadoSequenceDragSpeed);
  const tornadoSequenceDragDurationRef = useRef(tornadoSequenceDragDuration);
  const tornadoSequenceStayDurationRef = useRef(tornadoSequenceStayDuration);
  const tornadoSequenceExitModeRef = useRef(tornadoSequenceExitMode);
  const tornadoSequenceExitSpeedRef = useRef(tornadoSequenceExitSpeed);
  const tornadoSequenceLiftHeightRef = useRef(tornadoSequenceLiftHeight);
  const tornadoSequencePauseDurationRef = useRef(tornadoSequencePauseDuration);
  // Shared orbit angle for the tornado spin, whichever of swing/noclip/
  // watercraft is currently driving it (only one of those branches runs any
  // given frame, so one angle can serve all of them) — reset to 0 whenever
  // cameraMode switches into swing or noclip/watercraft (see that effect
  // below) so every entry starts the spin fresh.
  const tornadoAngleRef = useRef(0);
  // Look yaw captured the moment the whirlpool/tornado was seeded (see
  // seedTornadoFacing): FÖLJ CENTRUM turns the view by how far the
  // direction to the center has moved since then, so the center starts dead
  // ahead and LOOK still pans relative to it.
  const tornadoYawBaseRef = useRef(0);
  // Live orbit radius the camera actually uses this frame, in place of the
  // static tornadoRadius dial — pushed in/out by NAV+current (manual, always
  // available whenever tornadoOn) and by the TORNADO SEQUENCE state machine
  // (optional, see tornadoSeqPhaseRef below). Starts equal to tornadoRadius
  // so TORNADO looks unchanged until the player or the sequence pulls it in.
  const tornadoLiveRadiusRef = useRef(tornadoRadius);
  // Extra vertical offset added to the camera only during the TORNADO
  // SEQUENCE's "lift"/"pause"/"return" phases (see updateTornadoLiveRadius in
  // the physics loop) — always 0 outside of those, and outside the sequence
  // entirely.
  const tornadoLiftOffsetRef = useRef(0);
  // TORNADO SEQUENCE's own state machine: null whenever tornadoSequenceOn is
  // off, otherwise the current phase, when it started, and the orbit radius
  // captured at the start of the current "drag" phase — the "starting
  // position" the "lift" exit mode returns to once its pause elapses (see
  // TornadoSequenceExitMode in settingsShared.ts). Re-created fresh every
  // time the sequence is turned on so it always begins at "drag".
  const tornadoSeqPhaseRef = useRef<{
    phase: "drag" | "stay" | "exitOuter" | "lift" | "pause" | "return";
    startMs: number;
    startRadius: number;
  } | null>(null);
  // Continuous 0..1 "how tornado-y are we right now" blend, eased toward 1
  // while tornadoOn and cameraMode is swing/noclip/watercraft, toward 0
  // otherwise — regardless of how abruptly tornadoOn itself is toggled or
  // cameraMode switches (button, KAMERA dial, or the interval session) — see
  // its update in the render loop below. Scales the orbit's angular speed
  // and how much its offset contributes to the camera's position, so turning
  // TORNADO on/off ramps the spin up from (or back down to) a standstill —
  // and, while swinging, crossfades the pendulum arc and the circular orbit —
  // instead of snapping instantly.
  const tornadoBlendRef = useRef(0);
  // Same idea as tornadoBlendRef, but specifically for the water whirlpool
  // visual (uVortex* below), which only ever applies while swinging — so it
  // eases toward 1 only when tornadoOn && cameraMode==="swing", independent
  // of tornadoBlendRef staying high if the player then switches to flying.
  const vortexBlendRef = useRef(0);
  const tornadoCloudOnRef = useRef(tornadoCloudOn);
  const tornadoCloudYOffsetRef = useRef(tornadoCloudYOffset);
  // Live-updated by the noclip/swing tornado branches of the physics loop
  // whenever the tornado orbit is active this frame; read afterward to
  // position/scale/rotate the shared funnel-cloud mesh (tornadoCloudMeshRef,
  // created in the scene-setup effect below) — see tornadoCloudFadeRef too.
  const tornadoCloudMeshRef = useRef<THREE.Mesh | null>(null);
  // FREAK OUT's visible ride structure — built in the WebGL mount effect
  // (see buildFreakOutRig) and posed every frame from the same swing/ring
  // transforms freakOutPose() computes for the camera's seat.
  const freakOutRigRef = useRef<FreakOutRig | null>(null);
  const tornadoCloudFadeRef = useRef(0);
  const intervalIncludeFloatRef = useRef(intervalIncludeFloat);
  const intervalIncludeSwingRef = useRef(intervalIncludeSwing);
  const depthSineOnRef = useRef(depthSineOn);
  const depthSineAmpRef = useRef(depthSineAmp);
  const depthSineFreqRef = useRef(depthSineFreq);
  const depthSineSpeedRef = useRef(depthSineSpeed);
  const depthSineIntervalRef = useRef(depthSineInterval);
  const depthSinePeakRef = useRef(depthSinePeak);
  const depthSineWaveformRef = useRef(depthSineWaveform);
  const depthDriftSpeedRef = useRef(depthDriftSpeed);
  const depthDriftSineAmpRef = useRef(depthDriftSineAmp);
  const depthDriftSineSpeedRef = useRef(depthDriftSineSpeed);
  const depthDriftSinePhaseRef = useRef(depthDriftSinePhase);
  // LEVEL DRIFT's sine phase is integrated (radians) rather than derived
  // from t, so turning DRIFT SINUS TEMPO mid-cycle changes the rate
  // smoothly instead of jumping to a different point on the curve.
  const depthDriftSineAccRef = useRef(0);
  // DRIFT SINUS drives the NIVÅ DRIFT value itself (see its effect below);
  // this is the value the user set, which it swings around. Every non-sine
  // write keeps it in step, so while DRIFT SINUS is off it equals NIVÅ
  // DRIFT itself.
  const depthDriftSineBaseRef = useRef(initial.depthDriftSpeed);
  // Infinite water-level drift, much like noclip's FRITT FALL/OMVÄND
  // STIGNING: depthDriftVelRef eases toward depthDriftSpeedRef's target rate
  // and depthDriftRef accumulates that velocity into an unbounded offset —
  // added on top of the bounded DEPTH SINE oscillation in levelY below.
  const depthDriftVelRef = useRef(0);
  const depthDriftRef = useRef(initial.waterLevelOffset);
  useEffect(() => {
    const saveWaterLevel = () => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        const settings = saved ? JSON.parse(saved) : {};
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...settings, waterLevelOffset: depthDriftRef.current }),
        );
      } catch {
        /* quota or privacy mode — ignore */
      }
    };
    window.addEventListener("pagehide", saveWaterLevel);
    return () => window.removeEventListener("pagehide", saveWaterLevel);
  }, []);
  const hideWaterRef = useRef(hideWater);
  const midCloudsOnRef = useRef(midCloudsOn);
  const midCloudsHeightRef = useRef(midCloudsHeight);
  const skyCloudsOnRef = useRef(skyCloudsOn);
  const skyCloudsAltitudeRef = useRef(skyCloudsAltitude);
  const clouds3dSettingsRef = useRef(clouds3d.values);
  clouds3dSettingsRef.current = clouds3d.values;
  const bottomCloudsScaleRef = useRef(bottomCloudsScale);
  const skyCloudsScaleRef = useRef(skyCloudsScale);
  const cloudFadeSpeedRef = useRef(cloudFadeSpeed);
  const skyPuffsSettingsRef = useRef(skyPuffs.values);
  skyPuffsSettingsRef.current = skyPuffs.values;
  const swayAmpRef = useRef(swayAmp);
  // Per-mesh fade state (0..1) for the two main cloud decks — see
  // uOpacity/cloudFadeSpeedRef usage in animate() below.
  const midCloudFadeRef = useRef(0);
  const skyCloudFadeRef = useRef(0);
  const swaySpeedRef = useRef(swaySpeed);
  const swayBiasRef = useRef(swayBias);
  const surgeAmpRef = useRef(surgeAmp);
  const surgeSpeedRef = useRef(surgeSpeed);
  const surgeRotationModeRef = useRef(surgeRotationMode);
  const surgeRotationSpeedRef = useRef(surgeRotationSpeed);
  // Camera yaw read by the VIND panel's arrows and its MOT MIG/MED MIG.
  const getWindViewBearing = useCallback(
    () => ((((yawRef.current * 180) / Math.PI + 180) % 360) + 360) % 360,
    [],
  );
  const worldBoundaryOnRef = useRef(worldBoundaryOn);
  const worldBoundarySizeRef = useRef(worldBoundarySize);
  const worldBoundaryHeightRef = useRef(worldBoundaryHeight);
  const worldBoundaryYExtendRef = useRef(worldBoundaryYExtend);
  const waterFullWorldRef = useRef(waterFullWorld);
  const noclipFreeFallOnRef = useRef(noclipFreeFallOn);
  const noclipReverseRiseOnRef = useRef(noclipReverseRiseOn);
  const noclipAutoAlternateIntervalRef = useRef(noclipAutoAlternateInterval);
  // Eased vertical velocity actually applied in noclip mode (m/s): ramps
  // toward whatever FRITT FALL/OMVÄND STIGNING/HÖJD currently target instead
  // of snapping straight to it. See the physics loop below.
  const noclipVertVelRef = useRef(0);
  useEffect(() => {
    waveAmpBaseRef.current = waveAmp;
    ampRef.current = waveAmp;
  }, [waveAmp]);
  useEffect(() => {
    todRef.current = timeOfDay;
  }, [timeOfDay]);
  useEffect(() => {
    waveSpeedBaseRef.current = waveSpeed;
    speedRef.current = waveSpeed;
  }, [waveSpeed]);
  // FÄRDFART (waveTravel) rides on FREKVENS: crests travel waveTravel× as
  // fast while TEMPO's rise-and-sink rhythm stays, which for a travelling
  // wave means each crest is waveTravel× as long (speed = wavelength ×
  // tempo). See effectiveWaveFreq() in lib/settingsShared.ts.
  useEffect(() => {
    waveFreqBaseRef.current = waveFreq;
    waveTravelBaseRef.current = waveTravel;
    freqRef.current = effectiveWaveFreq(waveFreq, waveTravel);
  }, [waveFreq, waveTravel]);
  useEffect(() => {
    bobSpeedRef.current = bobSpeed;
  }, [bobSpeed]);
  useEffect(() => {
    buoyRef.current = buoyAmp;
  }, [buoyAmp]);
  useEffect(() => {
    heightRef.current = heightOffset;
  }, [heightOffset]);
  useEffect(() => {
    submergeRef.current = submergeAmp;
  }, [submergeAmp]);
  useEffect(() => {
    floatLiftRef.current = floatLift;
  }, [floatLift]);
  useEffect(() => {
    waveAnticipationRef.current = waveAnticipation;
  }, [waveAnticipation]);
  useEffect(() => {
    camOffXRef.current = camOffX;
  }, [camOffX]);
  useEffect(() => {
    camOffYRef.current = camOffY;
  }, [camOffY]);
  useEffect(() => {
    camOffZRef.current = camOffZ;
  }, [camOffZ]);
  useEffect(() => {
    stickRef.current = stick;
  }, [stick]);
  useEffect(() => {
    vertStickRef.current = vertStick;
  }, [vertStick]);
  useEffect(() => {
    rotStickRef.current = rotStick;
  }, [rotStick]);
  useEffect(() => {
    lookSpinStickRef.current = lookSpinStick;
  }, [lookSpinStick]);
  // GAMEPAD: the on-screen sticks' own values, so the render loop can add a
  // connected pad's sticks on top of them (stickRef = HUD + pad) without the
  // pad's share ever leaking back into the HUD state.
  const hudSticksRef = useRef({ stick, rotStick, vertStick });
  hudSticksRef.current = { stick, rotStick, vertStick };
  useEffect(() => {
    waterColorRef.current = waterColorIdx;
  }, [waterColorIdx]);
  useEffect(() => {
    customWaterTypesRef.current = customWaterTypes;
  }, [customWaterTypes]);
  useEffect(() => {
    waterOpacityRef.current = waterOpacity;
  }, [waterOpacity]);
  useEffect(() => {
    waterMaterialTintColorRef.current = waterMaterialTintColor;
  }, [waterMaterialTintColor]);
  useEffect(() => {
    waterMaterialTintOpacityRef.current = waterMaterialTintOpacity;
  }, [waterMaterialTintOpacity]);
  useEffect(() => {
    waterColorAlphaRef.current = waterColorAlpha;
  }, [waterColorAlpha]);
  useEffect(() => {
    waveBgCustomColorRef.current = waveBgCustomColor;
  }, [waveBgCustomColor]);
  useEffect(() => {
    waveBgOpacityRef.current = waveBgOpacity;
  }, [waveBgOpacity]);
  useEffect(() => {
    foamAmountRef.current = foamAmount;
  }, [foamAmount]);
  useEffect(() => {
    foamCoverageRef.current = foamCoverage;
  }, [foamCoverage]);
  useEffect(() => {
    foamScaleRef.current = foamScale;
  }, [foamScale]);
  useEffect(() => {
    foamColorRef.current = foamColor;
  }, [foamColor]);
  useEffect(() => {
    detailWavesRef.current = detailWaves;
  }, [detailWaves]);
  useEffect(() => {
    detailScaleRef.current = detailScale;
  }, [detailScale]);
  useEffect(() => {
    waterHueRef.current = waterHue;
  }, [waterHue]);
  useEffect(() => {
    waterSatRef.current = waterSat;
  }, [waterSat]);
  useEffect(() => {
    waterBrightRef.current = waterBright;
  }, [waterBright]);
  useEffect(() => {
    surfBrightRef.current = surfBright;
  }, [surfBright]);
  useEffect(() => {
    surfSatRef.current = surfSat;
  }, [surfSat]);
  useEffect(() => {
    turbidityRef.current = turbidity;
  }, [turbidity]);
  useEffect(() => {
    bottomIdxRef.current = bottomIdx;
  }, [bottomIdx]);
  useEffect(() => {
    leanRef.current = leanEnabled;
  }, [leanEnabled]);
  useEffect(() => {
    regularRef.current = regularWaves;
  }, [regularWaves]);
  useEffect(() => {
    realisticRef.current = realisticWaves;
  }, [realisticWaves]);
  useEffect(() => {
    dyingRef.current = dyingWave;
  }, [dyingWave]);
  useEffect(() => {
    dyingAmpRef.current = dyingWaveAmp;
  }, [dyingWaveAmp]);
  useEffect(() => {
    dyingSpeedRef.current = dyingWaveSpeed;
  }, [dyingWaveSpeed]);
  useEffect(() => {
    swellAmpRef.current = swellAmp;
  }, [swellAmp]);
  useEffect(() => {
    swellSpeedRef.current = swellSpeed;
  }, [swellSpeed]);
  useEffect(() => {
    regularCrossRef.current = regularCross;
  }, [regularCross]);
  useEffect(() => {
    standingRef.current = standingWaves;
  }, [standingWaves]);
  useEffect(() => {
    sloshRef.current = sloshWaves;
  }, [sloshWaves]);
  useEffect(() => {
    regularPeriodRef.current = regularPeriod;
  }, [regularPeriod]);
  useEffect(() => {
    wavePeakRef.current = wavePeak;
  }, [wavePeak]);
  useEffect(() => {
    waveHighQualityRef.current = waveHighQuality;
  }, [waveHighQuality]);
  useEffect(() => {
    backdropRef.current = backdropIdx;
  }, [backdropIdx]);
  useEffect(() => {
    wakeLockRef.current = wakeLock;
  }, [wakeLock]);
  useEffect(() => {
    audioSpatialRef.current = audioSpatial;
  }, [audioSpatial]);
  useEffect(() => {
    camFovRef.current = camFov;
  }, [camFov]);
  useEffect(() => {
    gogglesOnRef.current = gogglesOn;
  }, [gogglesOn]);
  useEffect(() => {
    gogglesFpsCapRef.current = gogglesFpsCap;
  }, [gogglesFpsCap]);
  useEffect(() => {
    targetFpsRef.current = targetFps;
  }, [targetFps]);
  useEffect(() => {
    resolutionScaleRef.current = resolutionScale;
  }, [resolutionScale]);
  useEffect(() => {
    lowGraphicsModeRef.current = lowGraphicsMode;
    applyReflMix();
  }, [lowGraphicsMode]);
  useEffect(() => {
    camNearRef.current = camNear;
  }, [camNear]);
  useEffect(() => {
    camFarRef.current = camFar;
  }, [camFar]);
  useEffect(() => {
    waveDirRef.current = waveDir;
  }, [waveDir]);
  useEffect(() => {
    floorDepthRef.current = floorDepth;
  }, [floorDepth]);
  useEffect(() => {
    floorTextureRef.current = floorTexture;
  }, [floorTexture]);
  useEffect(() => {
    floorLightingRef.current = floorLighting;
  }, [floorLighting]);
  useEffect(() => {
    floorCloudsAnimatedRef.current = floorCloudsAnimated;
  }, [floorCloudsAnimated]);
  // Start the orbit on the far side of the center from where the camera is
  // looking, so the whirlpool opens up in front of you instead of behind or
  // beside you. Camera offset is (cos a, sin a) * r and forward is
  // (-sin yaw, -cos yaw), so a = PI/2 - yaw puts the center straight ahead.
  // Skipped while a previous activation is still fading out, so a quick
  // off/on doesn't jump the camera.
  const seedTornadoFacing = useCallback(() => {
    if (tornadoBlendRef.current > 0.01) return;
    tornadoAngleRef.current = Math.PI / 2 - yawRef.current;
    tornadoYawBaseRef.current = yawRef.current;
  }, []);
  useEffect(() => {
    tornadoRadialSpeedRef.current = tornadoRadialSpeed;
  }, [tornadoRadialSpeed]);
  useEffect(() => {
    if (!tornadoOn) setTornadoRadialSpeed(0);
  }, [tornadoOn]);
  useEffect(() => {
    if (tornadoOn && !tornadoSequenceOn) {
      tornadoLiveRadiusRef.current = radiusAfterSettingChange(
        tornadoLiveRadiusRef.current,
        tornadoRadiusRef.current,
        tornadoRadius,
      );
    }
    tornadoRadiusRef.current = tornadoRadius;
  }, [tornadoRadius, tornadoOn, tornadoSequenceOn]);
  useEffect(() => {
    tornadoOnRef.current = tornadoOn;
    if (tornadoOn) seedTornadoFacing();
    // Fresh start every time TORNADO itself is (re)activated — same reset as
    // a camera-mode change (see that effect above), so neither the manual
    // radial control nor the sequence carries over a stale live
    // radius/lift/phase from a previous activation.
    tornadoLiveRadiusRef.current = tornadoRadiusRef.current;
    setTornadoLiveDistance(Math.abs(tornadoLiveRadiusRef.current));
    tornadoLiftOffsetRef.current = 0;
    tornadoSeqPhaseRef.current = null;
  }, [tornadoOn, seedTornadoFacing]);
  useEffect(() => {
    if (!tornadoOn) return;
    const syncDistance = () => {
      const distance = Math.abs(tornadoLiveRadiusRef.current);
      setTornadoLiveDistance((current) =>
        Math.abs(current - distance) >= 0.05 ? distance : current,
      );
    };
    syncDistance();
    const intervalId = window.setInterval(syncDistance, 50);
    return () => window.clearInterval(intervalId);
  }, [tornadoOn]);
  useEffect(() => {
    tornadoSpeedRef.current = tornadoSpeed;
  }, [tornadoSpeed]);
  useEffect(() => {
    tornadoDirectionRef.current = tornadoDirection;
  }, [tornadoDirection]);
  useEffect(() => {
    tornadoOpeningRef.current = tornadoOpening;
  }, [tornadoOpening]);
  useEffect(() => {
    tornadoFollowCenterRef.current = tornadoFollowCenter;
  }, [tornadoFollowCenter]);
  useEffect(() => {
    tornadoCenterDepthRef.current = tornadoCenterDepth;
  }, [tornadoCenterDepth]);
  useEffect(() => {
    tornadoCameraBehaviorRef.current = tornadoCameraBehavior;
  }, [tornadoCameraBehavior]);
  useEffect(() => {
    tornadoCenterLiftRef.current = tornadoCenterLift;
  }, [tornadoCenterLift]);
  useEffect(() => {
    tornadoAutoResetOnRef.current = tornadoAutoResetOn;
  }, [tornadoAutoResetOn]);
  useEffect(() => {
    tornadoAutoResetDelayRef.current = tornadoAutoResetDelay;
  }, [tornadoAutoResetDelay]);
  useEffect(() => {
    if (tornadoSequenceOn && !tornadoSequenceOnRef.current && tornadoOnRef.current) {
      whirlpoolCycleRef.current = { phase: "resetting", sinceMs: performance.now(), lifted: false };
    }
    tornadoSequenceOnRef.current = tornadoSequenceOn;
    // Fresh start every time the sequence is (re)enabled — always begins at
    // "drag" rather than resuming whatever phase a previous activation left
    // behind (armed lazily on the physics loop's next frame; see
    // updateTornadoLiveRadius).
    tornadoSeqPhaseRef.current = null;
  }, [tornadoSequenceOn]);
  useEffect(() => {
    tornadoSequenceDragSpeedRef.current = tornadoSequenceDragSpeed;
  }, [tornadoSequenceDragSpeed]);
  useEffect(() => {
    tornadoSequenceDragDurationRef.current = tornadoSequenceDragDuration;
  }, [tornadoSequenceDragDuration]);
  useEffect(() => {
    tornadoSequenceStayDurationRef.current = tornadoSequenceStayDuration;
  }, [tornadoSequenceStayDuration]);
  useEffect(() => {
    tornadoSequenceExitModeRef.current = tornadoSequenceExitMode;
  }, [tornadoSequenceExitMode]);
  useEffect(() => {
    tornadoSequenceExitSpeedRef.current = tornadoSequenceExitSpeed;
  }, [tornadoSequenceExitSpeed]);
  useEffect(() => {
    tornadoSequenceLiftHeightRef.current = tornadoSequenceLiftHeight;
  }, [tornadoSequenceLiftHeight]);
  useEffect(() => {
    tornadoSequencePauseDurationRef.current = tornadoSequencePauseDuration;
  }, [tornadoSequencePauseDuration]);
  useEffect(() => {
    tornadoCloudOnRef.current = tornadoCloudOn;
  }, [tornadoCloudOn]);
  useEffect(() => {
    tornadoCloudYOffsetRef.current = tornadoCloudYOffset;
  }, [tornadoCloudYOffset]);
  useEffect(() => {
    intervalIncludeFloatRef.current = intervalIncludeFloat;
  }, [intervalIncludeFloat]);
  useEffect(() => {
    intervalIncludeSwingRef.current = intervalIncludeSwing;
  }, [intervalIncludeSwing]);
  useEffect(() => {
    depthSineOnRef.current = depthSineOn;
  }, [depthSineOn]);
  useEffect(() => {
    depthSineAmpRef.current = depthSineAmp;
  }, [depthSineAmp]);
  useEffect(() => {
    depthSineFreqRef.current = depthSineFreq;
  }, [depthSineFreq]);
  useEffect(() => {
    depthSineSpeedRef.current = depthSineSpeed;
  }, [depthSineSpeed]);
  useEffect(() => {
    depthSineIntervalRef.current = depthSineInterval;
  }, [depthSineInterval]);
  useEffect(() => {
    depthSinePeakRef.current = depthSinePeak;
  }, [depthSinePeak]);
  useEffect(() => {
    depthSineWaveformRef.current = depthSineWaveform;
  }, [depthSineWaveform]);
  useEffect(() => {
    depthDriftSpeedRef.current = depthDriftSpeed;
  }, [depthDriftSpeed]);
  useEffect(() => {
    depthDriftSineAmpRef.current = depthDriftSineAmp;
  }, [depthDriftSineAmp]);
  useEffect(() => {
    depthDriftSineSpeedRef.current = depthDriftSineSpeed;
  }, [depthDriftSineSpeed]);
  useEffect(() => {
    depthDriftSinePhaseRef.current = depthDriftSinePhase;
  }, [depthDriftSinePhase]);
  // DRIFT SINUS: while on, rewrites NIVÅ DRIFT ~10×/s as base + AMP·sin(2π·
  // TEMPO·t + FAS), so there's only one drift rate and the dial (HUD, phone
  // and settings) visibly swings with it. Turning it off puts the dial back
  // on its base value.
  useEffect(() => {
    if (!depthDriftSineOn) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      depthDriftSineAccRef.current =
        (depthDriftSineAccRef.current + dt * depthDriftSineSpeedRef.current * Math.PI * 2) %
        (Math.PI * 2);
      const offset =
        Math.sin(depthDriftSineAccRef.current + (depthDriftSinePhaseRef.current * Math.PI) / 180) *
        depthDriftSineAmpRef.current;
      const v = +Math.max(-20, Math.min(20, depthDriftSineBaseRef.current + offset)).toFixed(2);
      setDepthDriftSpeed(v);
    }, 100);
    return () => {
      window.clearInterval(id);
      setDepthDriftSpeed(+depthDriftSineBaseRef.current.toFixed(2));
    };
  }, [depthDriftSineOn]);
  // What every NIVÅ DRIFT control (HUD dial, phone, settings, drawer) calls:
  // the value the user sets becomes the centre DRIFT SINUS swings around
  // (and what the dial returns to when it's turned off) instead of being
  // overwritten by the next sine step.
  const setDepthDriftSpeedUser: Dispatch<SetStateAction<number>> = (action) => {
    // ± steps apply to the base, not to wherever the swing currently is.
    const prev = depthDriftSineBaseRef.current;
    const next = typeof action === "function" ? action(prev) : action;
    depthDriftSineBaseRef.current = next;
    setDepthDriftSpeed(next);
  };
  useEffect(() => {
    hideWaterRef.current = hideWater;
  }, [hideWater]);
  useEffect(() => {
    midCloudsOnRef.current = midCloudsOn;
  }, [midCloudsOn]);
  useEffect(() => {
    midCloudsHeightRef.current = midCloudsHeight;
  }, [midCloudsHeight]);
  useEffect(() => {
    skyCloudsOnRef.current = skyCloudsOn;
  }, [skyCloudsOn]);
  useEffect(() => {
    skyCloudsAltitudeRef.current = skyCloudsAltitude;
  }, [skyCloudsAltitude]);
  useEffect(() => {
    bottomCloudsScaleRef.current = bottomCloudsScale;
  }, [bottomCloudsScale]);
  useEffect(() => {
    skyCloudsScaleRef.current = skyCloudsScale;
  }, [skyCloudsScale]);
  useEffect(() => {
    cloudFadeSpeedRef.current = cloudFadeSpeed;
  }, [cloudFadeSpeed]);
  useEffect(() => {
    swayAmpRef.current = swayAmp;
  }, [swayAmp]);
  useEffect(() => {
    swaySpeedRef.current = swaySpeed;
  }, [swaySpeed]);
  useEffect(() => {
    swayBiasRef.current = swayBias;
  }, [swayBias]);
  useEffect(() => {
    surgeAmpRef.current = surgeAmp;
  }, [surgeAmp]);
  useEffect(() => {
    surgeSpeedRef.current = surgeSpeed;
  }, [surgeSpeed]);
  useEffect(() => {
    surgeRotationModeRef.current = surgeRotationMode;
  }, [surgeRotationMode]);
  useEffect(() => {
    surgeRotationSpeedRef.current = surgeRotationSpeed;
  }, [surgeRotationSpeed]);
  useEffect(() => {
    worldBoundaryOnRef.current = worldBoundaryOn;
  }, [worldBoundaryOn]);
  useEffect(() => {
    worldBoundarySizeRef.current = worldBoundarySize;
  }, [worldBoundarySize]);
  useEffect(() => {
    worldBoundaryHeightRef.current = worldBoundaryHeight;
  }, [worldBoundaryHeight]);
  useEffect(() => {
    worldBoundaryYExtendRef.current = worldBoundaryYExtend;
  }, [worldBoundaryYExtend]);
  useEffect(() => {
    noclipFreeFallOnRef.current = noclipFreeFallOn;
    // Mutually exclusive: turning FRITT FALL on cancels OMVÄND STIGNING.
    if (noclipFreeFallOn) setNoclipReverseRiseOn(false);
  }, [noclipFreeFallOn]);
  useEffect(() => {
    noclipReverseRiseOnRef.current = noclipReverseRiseOn;
    if (noclipReverseRiseOn) setNoclipFreeFallOn(false);
  }, [noclipReverseRiseOn]);
  useEffect(() => {
    noclipAutoAlternateIntervalRef.current = noclipAutoAlternateInterval;
  }, [noclipAutoAlternateInterval]);
  // Auto-alternate driver: while on, flips FRITT FALL/OMVÄND STIGNING back
  // and forth every noclipAutoAlternateInterval seconds. Reads the interval
  // from a ref each tick (like the interval-session driver above) so dialing
  // it live never restarts the cycle's current phase. Turning it off (via
  // the toggle or unmount) clears both so noclip falls back to plain
  // HÖJD/NAV control instead of freezing mid-fall or mid-rise.
  useEffect(() => {
    if (!noclipAutoAlternateOn) return;
    let phaseIsFall = true;
    let phaseStart = performance.now();
    setNoclipFreeFallOn(true);
    setNoclipReverseRiseOn(false);
    const id = window.setInterval(() => {
      const durationMs = Math.max(1, noclipAutoAlternateIntervalRef.current) * 1000;
      if (performance.now() - phaseStart >= durationMs) {
        phaseIsFall = !phaseIsFall;
        phaseStart = performance.now();
        setNoclipFreeFallOn(phaseIsFall);
        setNoclipReverseRiseOn(!phaseIsFall);
      }
    }, 100);
    return () => {
      window.clearInterval(id);
      setNoclipFreeFallOn(false);
      setNoclipReverseRiseOn(false);
    };
  }, [noclipAutoAlternateOn]);
  // Live reflection-strength dial → shader (multiplies the surface's base).
  useEffect(() => {
    reflStrengthRef.current = reflStrength;
    applyReflMix();
  }, [reflStrength]);
  useEffect(() => {
    bottomColorRef.current = bottomColor;
  }, [bottomColor]);
  useEffect(() => {
    sphereMaterialRef.current = sphereMaterial;
  }, [sphereMaterial]);
  useEffect(() => {
    waterCloudsOnRef.current = waterCloudsOn;
  }, [waterCloudsOn]);
  useEffect(() => {
    raytracedMaterialRef.current = raytracedMaterial;
  }, [raytracedMaterial]);
  useEffect(() => {
    raytracedStrengthRef.current = raytracedStrength;
  }, [raytracedStrength]);
  useEffect(() => {
    causticsOnRef.current = causticsOn;
  }, [causticsOn]);
  useEffect(() => {
    chromaticAberrationOnRef.current = chromaticAberrationOn;
  }, [chromaticAberrationOn]);
  useEffect(() => {
    chromaticAberrationAmountRef.current = chromaticAberrationAmount;
  }, [chromaticAberrationAmount]);
  useEffect(() => {
    betterLightingOnRef.current = betterLightingOn;
  }, [betterLightingOn]);
  useEffect(() => {
    lightingReflStrengthRef.current = lightingReflStrength;
  }, [lightingReflStrength]);
  useEffect(() => {
    shadowsOnRef.current = shadowsOn;
  }, [shadowsOn]);
  useEffect(() => {
    retroOnRef.current = retroOn;
  }, [retroOn]);
  useEffect(() => {
    retroPaletteRef.current = retroPalette;
  }, [retroPalette]);
  useEffect(() => {
    retroPixelSizeRef.current = retroPixelSize;
  }, [retroPixelSize]);
  useEffect(() => {
    retroDitherRef.current = retroDither;
  }, [retroDither]);
  useEffect(() => {
    retroScanlinesRef.current = retroScanlines;
  }, [retroScanlines]);
  useEffect(() => {
    waterGlowOnRef.current = waterGlowOn;
  }, [waterGlowOn]);
  useEffect(() => {
    waterGlowColorRef.current = waterGlowColor;
  }, [waterGlowColor]);
  useEffect(() => {
    waterGlowStrengthRef.current = waterGlowStrength;
  }, [waterGlowStrength]);
  useEffect(() => {
    waterGlowEveningOnlyRef.current = waterGlowEveningOnly;
  }, [waterGlowEveningOnly]);
  useEffect(() => {
    envDaylightTintOnRef.current = envDaylightTintOn;
  }, [envDaylightTintOn]);
  useEffect(() => {
    envDaylightTintStrengthRef.current = envDaylightTintStrength;
  }, [envDaylightTintStrength]);
  useEffect(() => {
    envDayNightAutoOnRef.current = envDayNightAutoOn;
  }, [envDayNightAutoOn]);
  useEffect(() => {
    envSunTintOnRef.current = envSunTintOn;
  }, [envSunTintOn]);
  useEffect(() => {
    fireworksAudioOnRef.current = audioOn;
  }, [
    fireworksOn,
    fireworksIntensity,
    fireworksRate,
    fireworksDistance,
    fireworksLightsOn,
    fireworksLightStrength,
    fireworksSoundOn,
    fireworksVolume,
    audioOn,
  ]);
  // NEONACCENT: recolor the loaded scene's "-neon" materials right away (a
  // newly loaded scene picks the current color up in its loader instead).
  useEffect(() => {
    if (modelRef.current) applyNeonAccent(modelRef.current, neonAccentColor);
  }, [neonAccentColor]);
  // NEONGLÖD: the scene's own glowing (emissive) materials follow the
  // primary neon color, or go back to their authored colors when off.
  useEffect(() => {
    if (modelRef.current) applyNeonGlow(modelRef.current, neonGlowFollow ? neonPrimary : null);
  }, [neonPrimary, neonGlowFollow]);
  useEffect(() => {
    auroraSettingsRef.current = aurora.values;
  }, [aurora.values]);
  useEffect(() => {
    sphereStrengthRef.current = sphereStrength;
  }, [sphereStrength]);
  useEffect(() => {
    trochoidRef.current = trochoid;
  }, [trochoid]);
  useEffect(() => {
    heaveSkewRef.current = heaveSkew;
  }, [heaveSkew]);
  useEffect(() => {
    noclipSpeedRef.current = noclipSpeed;
  }, [noclipSpeed]);
  useEffect(() => {
    noclipFallRiseSpeedRef.current = noclipFallRiseSpeed;
  }, [noclipFallRiseSpeed]);
  useEffect(() => {
    noclipVertEaseTimeRef.current = noclipVertEaseTime;
  }, [noclipVertEaseTime]);
  useEffect(() => {
    bodyflightAirflowRef.current = bodyflightAirflow;
  }, [bodyflightAirflow]);
  useEffect(() => {
    bodyflightGravityRef.current = bodyflightGravity;
  }, [bodyflightGravity]);
  useEffect(() => {
    bodyflightHoverHeightRef.current = bodyflightHoverHeight;
  }, [bodyflightHoverHeight]);
  useEffect(() => {
    bodyStickRef.current = bodyStick;
  }, [bodyStick]);
  useEffect(() => {
    noclipHeaveOnRef.current = noclipHeaveOn;
  }, [noclipHeaveOn]);
  useEffect(() => {
    noclipSwayOnRef.current = noclipSwayOn;
  }, [noclipSwayOn]);
  useEffect(() => {
    swingPositionYRef.current = swingPositionY;
  }, [swingPositionY]);
  useEffect(() => {
    swingIntensityRef.current = swingIntensity;
  }, [swingIntensity]);
  useEffect(() => {
    swingSpeedRef.current = swingSpeed;
  }, [swingSpeed]);
  useEffect(() => {
    swingForwardAngleRef.current = swingForwardAngle;
  }, [swingForwardAngle]);
  useEffect(() => {
    swingBackwardAngleRef.current = swingBackwardAngle;
  }, [swingBackwardAngle]);
  useEffect(() => {
    swingLeftAngleRef.current = swingLeftAngle;
  }, [swingLeftAngle]);
  useEffect(() => {
    swingRightAngleRef.current = swingRightAngle;
  }, [swingRightAngle]);
  useEffect(() => {
    swingForwardPaceRef.current = swingForwardPace;
    swingBackwardPaceRef.current = swingBackwardPace;
    swingLeftPaceRef.current = swingLeftPace;
    swingRightPaceRef.current = swingRightPace;
  }, [swingForwardPace, swingBackwardPace, swingLeftPace, swingRightPace]);
  useEffect(() => {
    swingCameraTiltRef.current = swingCameraTilt;
  }, [swingCameraTilt]);
  useEffect(() => {
    swingXFactorRef.current = swingXFactor;
  }, [swingXFactor]);
  useEffect(() => {
    swingHeightRef.current = swingHeight;
  }, [swingHeight]);
  useEffect(() => {
    swingYWaveformRef.current = swingYWaveform;
  }, [swingYWaveform]);
  useEffect(() => {
    swingHookRef.current = swingHook;
  }, [swingHook]);
  useEffect(() => {
    swingCordColorRef.current = swingCordColor;
  }, [swingCordColor]);
  useEffect(() => {
    swingCordThicknessRef.current = swingCordThickness;
  }, [swingCordThickness]);
  useEffect(() => {
    swingCordSoftnessRef.current = swingCordSoftness;
  }, [swingCordSoftness]);
  useEffect(() => {
    swingPadRef.current = swingPad;
  }, [swingPad]);
  useEffect(() => {
    freakOutOnRef.current = freakOutOn;
  }, [freakOutOn]);
  useEffect(() => {
    freakOutSwingAxisRef.current = freakOutSwingAxis;
  }, [freakOutSwingAxis]);
  useEffect(() => {
    freakOutSwingAngleRef.current = freakOutSwingAngle;
  }, [freakOutSwingAngle]);
  useEffect(() => {
    freakOutSwingAxis2Ref.current = freakOutSwingAxis2;
  }, [freakOutSwingAxis2]);
  useEffect(() => {
    freakOutSwingAngle2Ref.current = freakOutSwingAngle2;
  }, [freakOutSwingAngle2]);
  useEffect(() => {
    freakOutSwingSpeedRef.current = freakOutSwingSpeed;
  }, [freakOutSwingSpeed]);
  useEffect(() => {
    freakOutSwingLengthRef.current = freakOutSwingLength;
  }, [freakOutSwingLength]);
  useEffect(() => {
    freakOutRingRadiusRef.current = freakOutRingRadius;
  }, [freakOutRingRadius]);
  useEffect(() => {
    freakOutRotationOnRef.current = freakOutRotationOn;
  }, [freakOutRotationOn]);
  useEffect(() => {
    freakOutRotationAxisRef.current = freakOutRotationAxis;
  }, [freakOutRotationAxis]);
  useEffect(() => {
    freakOutRotationSpeedRef.current = freakOutRotationSpeed;
  }, [freakOutRotationSpeed]);
  useEffect(() => {
    freakOutRotationPeakSpeedRef.current = freakOutRotationPeakSpeed;
  }, [freakOutRotationPeakSpeed]);
  useEffect(() => {
    freakOutRotationRecoveryRef.current = freakOutRotationRecovery;
  }, [freakOutRotationRecovery]);
  useEffect(() => {
    freakOutRotationOscillateRef.current = freakOutRotationOscillate;
  }, [freakOutRotationOscillate]);
  useEffect(() => {
    freakOutRotationOscillateSpeedRef.current = freakOutRotationOscillateSpeed;
  }, [freakOutRotationOscillateSpeed]);
  useEffect(() => {
    freakOutRotationOscillateEveryOtherRef.current = freakOutRotationOscillateEveryOther;
  }, [freakOutRotationOscillateEveryOther]);
  useEffect(() => {
    freakOutRotationKickOnRef.current = freakOutRotationKickOn;
  }, [freakOutRotationKickOn]);
  useEffect(() => {
    freakOutRotationKickRef.current = freakOutRotationKick;
  }, [freakOutRotationKick]);
  useEffect(() => {
    freakOutFloatYOffsetRef.current = freakOutFloatYOffset;
  }, [freakOutFloatYOffset]);
  useEffect(() => {
    freakOutRotationDirectionRef.current = freakOutRotationDirection;
  }, [freakOutRotationDirection]);
  useEffect(() => {
    freakOutViewFixedHeadingRef.current = freakOutViewFixedHeading;
  }, [freakOutViewFixedHeading]);
  useEffect(() => {
    freakOutShowArmRef.current = freakOutShowArm;
  }, [freakOutShowArm]);
  useEffect(() => {
    freakOutShowFrameRef.current = freakOutShowFrame;
  }, [freakOutShowFrame]);
  useEffect(() => {
    freakOutShowTopRingRef.current = freakOutShowTopRing;
  }, [freakOutShowTopRing]);
  useEffect(() => {
    freakOutShowHubRef.current = freakOutShowHub;
  }, [freakOutShowHub]);
  useEffect(() => {
    freakOutRingLevelRef.current = freakOutRingLevel;
  }, [freakOutRingLevel]);
  useEffect(() => {
    freakOutSeatsOnRef.current = freakOutSeatsOn;
  }, [freakOutSeatsOn]);
  useEffect(() => {
    freakOutSeatCountRef.current = freakOutSeatCount;
  }, [freakOutSeatCount]);
  useEffect(() => {
    freakOutCameraSeatRef.current = freakOutCameraSeat;
  }, [freakOutCameraSeat]);
  useEffect(() => {
    freakOutSeatPostLengthRef.current = freakOutSeatPostLength;
  }, [freakOutSeatPostLength]);
  useEffect(() => {
    freakOutSeatColorRef.current = freakOutSeatColor;
  }, [freakOutSeatColor]);
  useEffect(() => {
    freakOutRingColorRef.current = freakOutRingColor;
  }, [freakOutRingColor]);
  useEffect(() => {
    freakOutPostColorRef.current = freakOutPostColor;
  }, [freakOutPostColor]);
  useEffect(() => {
    freakOutArmColorRef.current = freakOutArmColor;
  }, [freakOutArmColor]);
  useEffect(() => {
    freakOutFrameColorRef.current = freakOutFrameColor;
  }, [freakOutFrameColor]);
  useEffect(() => {
    swingKeepSpeedRef.current = swingKeepSpeed;
  }, [swingKeepSpeed]);
  useEffect(() => {
    swingKeepSpeedRefHeightRef.current = swingKeepSpeedRefHeight;
  }, [swingKeepSpeedRefHeight]);
  // Live YTA dial → rescale the already-created water/cloud meshes (a no-op
  // until the WebGL mount effect below has run and populated the refs; that
  // effect applies the same scale itself when first creating them).
  useEffect(() => {
    surfaceAreaRef.current = surfaceArea;
    // The near, finely-tessellated ocean tier stays at scale 1 (see
    // OCEAN_FAR_INNER_RADIUS above) — only its coarse far ring follows the
    // dial, and it's rebuilt (not scaled) so its inner radius stays fixed.
    const cloudScale = surfaceArea / CLOUD_BASE_SIZE;
    midCloudsMeshRef.current?.scale.set(cloudScale, 1, cloudScale);
    // The sky deck and its VÄRLDSGRÄNS extend layers are built at
    // FLOOR_SIZE and stay at scale 1, so they always span the same area as
    // the seafloor instead of shrinking with this dial.
  }, [surfaceArea]);
  // Far ocean ring follows VATTEN ÖVER HELA VÄRLDEN + the world size, or
  // RUMSSTORLEK when that's off — rebuilt (not scaled) so its inner radius
  // stays fixed.
  useEffect(() => {
    waterFullWorldRef.current = waterFullWorld;
    const farOcean = farOceanRef.current;
    if (farOcean) {
      farOcean.geometry.dispose();
      farOcean.geometry = buildFarOceanGeometry(
        waterPlaneExtent(waterFullWorld, worldBoundarySize, surfaceArea),
      );
    }
  }, [waterFullWorld, worldBoundarySize, surfaceArea]);
  // Live torus-ring settings → the field manager (a no-op via `?.` until the
  // WebGL mount effect below has run and constructed it; that effect builds
  // it with these same values as its initial config).
  useEffect(() => {
    torusRingsFxRef.current?.configure(torusRings.values, lowGraphicsMode);
  }, [torusRings.values, lowGraphicsMode]);
  // Mode switch: hand off position/orientation continuity between schemes so
  // switching never teleports the camera. Entering noclip seeds its vertical
  // position from wherever the wave spring last had the camera; entering
  // swing captures the current look yaw as the pendulum's swing plane and
  // arms a short blend (swingBlendRef) so the pendulum's y and horizontal
  // arc ease in from wherever the camera actually was, instead of snapping
  // straight to the swing formula's value for the current clock phase. All
  // three (float included) also reset tornadoAngleRef to 0 so TORNADO's spin
  // (if on) starts fresh rather than resuming whatever angle it was left at
  // by the other mode — TORNADO's own activation/deactivation is eased
  // separately via tornadoBlendRef/vortexBlendRef in the render loop, not by
  // this effect.
  useEffect(() => {
    cameraModeRef.current = cameraMode;
    if (cameraMode === "noclip" || cameraMode === "watercraft") {
      posRef.current.y = camYRef.current ?? swingPositionYRef.current;
      noclipVertVelRef.current = 0;
      noclipHeaveOffsetRef.current = 0;
      seedTornadoFacing();
      tornadoLiveRadiusRef.current = tornadoRadiusRef.current;
      tornadoLiftOffsetRef.current = 0;
      tornadoSeqPhaseRef.current = null;
      // Unlike noclip (which deliberately never teleports), entering
      // watercraft mode snaps the camera to just outside the raft — the
      // player could otherwise be flying anywhere in open water with no way
      // to know which direction the raft is in.
      if (cameraMode === "watercraft") {
        posRef.current.x = WATERCRAFT_RAFT_X;
        posRef.current.z = WATERCRAFT_RAFT_Z + 15;
        posRef.current.y = 6;
        camYRef.current = 6;
        yawRef.current = 0;
        pitchRef.current = -0.28;
      }
    } else if (cameraMode === "swing") {
      swingYawRef.current = yawRef.current;
      seedTornadoFacing();
      if (!keepTornadoRadiusOnModeSwitchRef.current)
        tornadoLiveRadiusRef.current = tornadoRadiusRef.current;
      tornadoLiftOffsetRef.current = 0;
      tornadoSeqPhaseRef.current = null;
      swingBlendRef.current = {
        fromY: camYRef.current ?? swingPositionYRef.current,
        startMs: performance.now(),
      };
    } else if (cameraMode === "float") {
      seedTornadoFacing();
      if (!keepTornadoRadiusOnModeSwitchRef.current)
        tornadoLiveRadiusRef.current = tornadoRadiusRef.current;
      tornadoLiftOffsetRef.current = 0;
      tornadoSeqPhaseRef.current = null;
    } else if (cameraMode === "bodyflight") {
      // Like FLYG, never teleports: the body starts falling (or floating)
      // from wherever the camera already was.
      posRef.current.y = camYRef.current ?? swingPositionYRef.current;
      bodyflightVelYRef.current = 0;
      bodyflightVelXZRef.current = { x: 0, z: 0 };
      seedTornadoFacing();
      tornadoLiveRadiusRef.current = tornadoRadiusRef.current;
      tornadoLiftOffsetRef.current = 0;
      tornadoSeqPhaseRef.current = null;
    }
    keepTornadoRadiusOnModeSwitchRef.current = false;
  }, [cameraMode, seedTornadoFacing]);

  // WHIRLPOOL CAMERA "lift": the moment the whirlpool switches on while
  // swimming (the WHIRLPOOL toggle, or a scene's STRÖMMAR whirlpool pulling
  // you into its throat), lift the swimmer up out of the water into GUNGA.
  // Entering swing eases the camera up to GUNGA POSITION Y (swingBlendRef
  // above) and TORNADO stays on, so the whirlpool keeps turning beneath the
  // swing. Only on the switch-on edge, so going back to FRI afterwards
  // stays in FRI.
  const tornadoWasOnRef = useRef(tornadoOn);
  useEffect(() => {
    const was = tornadoWasOnRef.current;
    tornadoWasOnRef.current = tornadoOn;
    if (
      !was &&
      tornadoOn &&
      cameraModeRef.current === "float" &&
      tornadoCameraBehaviorRef.current === "lift"
    ) {
      whirlpoolCycleRef.current = { phase: "center", sinceMs: performance.now(), lifted: true };
      setCameraMode("swing");
    }
  }, [tornadoOn, setCameraMode]);

  // RESET WHIRLPOOL (button, and WHIRLPOOL AUTO RESET after its delay):
  // restart the whirlpool cycle smoothly — the orbit eases back out to
  // tornadoRadius at SEQUENCE EXIT SPEED (see updateTornadoLiveRadius), the
  // TORNADO SEQUENCE starts over from its first phase, and if the whirlpool
  // lifted the swimmer into GUNGA, they come back down to FRI at the center
  // first. FOLLOW DOWN then pulls them in again, so the cycle repeats.
  const resetWhirlpoolCycle = useCallback(() => {
    const cyc = whirlpoolCycleRef.current;
    tornadoSeqPhaseRef.current = null;
    if (cyc.lifted && cameraModeRef.current === "swing") {
      keepTornadoRadiusOnModeSwitchRef.current = true;
      setCameraMode("float");
    }
    whirlpoolCycleRef.current = { phase: "resetting", sinceMs: performance.now(), lifted: false };
  }, [setCameraMode]);
  const resetWhirlpoolCycleRef = useRef(resetWhirlpoolCycle);
  useEffect(() => {
    resetWhirlpoolCycleRef.current = resetWhirlpoolCycle;
  }, [resetWhirlpoolCycle]);

  // Keep the bottom camera-settings drawer's active tab in sync with whatever
  // mode the camera actually switches to (top toggle, settings dial, or the
  // interval session driver below) — so it's always showing the dials for
  // the mode currently in effect the moment it's opened.
  useEffect(() => {
    setCameraDrawerTab(cameraMode);
  }, [cameraMode]);
  // The drawer's tab row scrolls sideways rather than wrapping, so keep the
  // active tab scrolled into view whenever it changes or the drawer opens.
  const drawerTabRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cameraDrawerOpen) return;
    drawerTabRowRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cameraDrawerOpen, cameraDrawerTab]);

  // Interval session driver: while on, cycles cameraMode through whichever of
  // "float" (FRI/default) and "swing" (GUNGA, optionally TORNADO) are
  // enabled (intervalInclude{Float,Swing}) every intervalDuration seconds,
  // ticking a low-frequency (10Hz) clock for
  // the bottom HUD progress bars. The pool is rebuilt from those refs on
  // every tick so live toggling applies immediately without restarting the
  // effect; falls back to ["float"] if a user switches every mode off. Reads
  // duration/type/count from refs each tick for the same reason. A 10Hz poll
  // (rather than hooking into the WebGL RAF loop) is plenty smooth for a
  // progress bar and keeps this concern fully decoupled from the render loop.
  //
  // Whenever GUNGA is on either side of a transition (leaving it or about to
  // enter it), that switch is held, once the interval's final SYNC_WINDOW_MS
  // begin, until the pendulum (swingThetaRef, kept live by the RAF loop
  // regardless of cameraMode — see its declaration above) next passes
  // through the bottom of its arc (theta crossing zero, nearest the water):
  // entering GUNGA there means it always starts by pulling up away from the
  // water, and leaving GUNGA there means it always hands off right as it's
  // down nearest the water, instead of snapping mid-arc either way. Detected
  // as a sign flip between consecutive 100ms samples rather than an
  // exact-zero epsilon — the bob moves fastest in angle right at the
  // bottom, so a magnitude threshold would be easy to sample straight
  // through, while crossings themselves are seconds apart at any sane
  // GUNGA INTENSITET, far coarser than the poll rate. Falls back to the
  // hard deadline if no crossing turns up in time (e.g. an extremely slow
  // swing), so a session can never hang waiting on one. Transitions that
  // don't involve GUNGA at all always just use the hard deadline, since the
  // pendulum-arc sync has nothing to do with them.
  useEffect(() => {
    if (!intervalSessionOn) {
      setIntervalIndex(0);
      setIntervalProgress(0);
      setIntervalElapsedTotal(0);
      return;
    }
    const SYNC_WINDOW_MS = 5000;
    let stopped = false;
    let idx = 0;
    const sessionStart = performance.now();
    let intervalStart = sessionStart;
    let prevTheta = swingThetaRef.current;
    const buildPool = (): CameraMode[] => {
      const pool: CameraMode[] = [];
      if (intervalIncludeFloatRef.current) pool.push("float");
      if (intervalIncludeSwingRef.current) pool.push("swing");
      return pool.length > 0 ? pool : ["float"];
    };
    setCameraMode(buildPool()[0]);
    setIntervalIndex(0);
    setIntervalProgress(0);
    setIntervalElapsedTotal(0);
    const id = window.setInterval(() => {
      if (stopped) return;
      const now = performance.now();
      const durationMs = Math.max(1, intervalDurationRef.current) * 1000;
      const remainingMs = durationMs - (now - intervalStart);
      const pool = buildPool();
      const curMode = pool[idx % pool.length];
      const nextMode = pool[(idx + 1) % pool.length];
      const involvesSwing = curMode === "swing" || nextMode === "swing";
      const theta = swingThetaRef.current;
      const crossedBottom = Math.sign(theta) !== Math.sign(prevTheta);
      prevTheta = theta;
      const dueBySync = involvesSwing && remainingMs <= SYNC_WINDOW_MS && crossedBottom;
      if (dueBySync || remainingMs <= 0) {
        idx += 1;
        if (intervalSessionTypeRef.current === "fixed" && idx >= intervalCountRef.current) {
          stopped = true;
          setIntervalSessionOn(false);
          return;
        }
        intervalStart = now;
        const nextPool = buildPool();
        setCameraMode(nextPool[idx % nextPool.length]);
        setIntervalIndex(idx);
      }
      setIntervalProgress(Math.min(1, (now - intervalStart) / durationMs));
      setIntervalElapsedTotal((now - sessionStart) / 1000);
    }, 100);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [intervalSessionOn]);
  // Set STRÖM/SVAJ's real direction to an exact bearing (keeping whatever
  // magnitude/strength it already had, defaulting to full if it was at
  // rest), then immediately re-derive the knob's on-screen position for it —
  // the numeric RIKTNING dials go through this instead of dragging the pad.
  const setStickBearing = (
    worldRef: { current: { x: number; z: number } },
    displayRef: { current: { x: number; y: number } },
    setDisplay: (v: { x: number; y: number }) => void,
    deg: number,
  ) => {
    const mag = Math.hypot(worldRef.current.x, worldRef.current.z) || 1;
    const w = bearingToWorldXZ(deg, mag);
    worldRef.current = w;
    const disp = worldXZToPad(w.x, w.z, yawRef.current);
    displayRef.current = disp;
    setDisplay(disp);
    // SVAJ RIKTNING is the one RIKTNING dial that can drive VÅGRIKTNING too —
    // see syncWaveWithSway (SVAJ's on-screen pad does the same in its own
    // onChange handler below).
    if (worldRef === swayWorldRef && syncWaveWithSway) {
      setWaveDir(((deg % 360) + 360) % 360);
    }
  };

  // SURGE DIRECTION's own setter, distinct from setStickBearing above:
  // surgeWorldRef is always a pure unit direction (magnitude carries no
  // meaning the way it does for the STRÖM/SVAJ pads), and — unlike those —
  // it's also rewritten every frame from surgeAngleRef whenever
  // surgeRotationMode is turning or wandering it. Routing manual dial input
  // through surgeAngleRef too (instead of writing surgeWorldRef directly)
  // keeps both in sync, so a manual nudge while cw/ccw/random is running
  // becomes the new starting point instead of being overwritten next frame.
  const setSurgeBearing = (deg: number) => {
    surgeAngleRef.current = ((((deg % 360) + 360) % 360) * Math.PI) / 180;
    const w = { x: Math.sin(surgeAngleRef.current), z: Math.cos(surgeAngleRef.current) };
    surgeWorldRef.current = w;
    const disp = worldXZToPad(w.x, w.z, yawRef.current);
    surgeDisplayRef.current = disp;
    setSurgeStick(disp);
  };

  const resetToDefaults = () => {
    setWaveAmp(DEFAULTS.waveAmp);
    setWaveSpeed(DEFAULTS.waveSpeed);
    setWaveFreq(DEFAULTS.waveFreq);
    setWaveTravel(DEFAULTS.waveTravel);
    setBobSpeed(DEFAULTS.bobSpeed);
    setBuoyAmp(DEFAULTS.buoyAmp);
    setHeightOffset(DEFAULTS.heightOffset);
    setSubmergeAmp(DEFAULTS.submergeAmp);
    setFloatLift(DEFAULTS.floatLift);
    setWaveAnticipation(DEFAULTS.waveAnticipation);
    setCamOffX(DEFAULTS.camOffX);
    setCamOffY(DEFAULTS.camOffY);
    setCamOffZ(DEFAULTS.camOffZ);
    setAudioOn(DEFAULTS.audioOn);
    setAudioVol(DEFAULTS.audioVol);
    setAudioSyncSpeed(DEFAULTS.audioSyncSpeed);
    setAudioSpatial(DEFAULTS.audioSpatial);
    setWaterSoundIdx(DEFAULTS.waterSoundIdx);
    setWaterColorIdx(DEFAULTS.waterColorIdx);
    setCustomWaterTypes(DEFAULTS.customWaterTypes);
    setWaterOpacity(DEFAULTS.waterOpacity);
    setWaterMaterialTintColor(DEFAULTS.waterMaterialTintColor);
    setWaterMaterialTintOpacity(DEFAULTS.waterMaterialTintOpacity);
    setWaterColorAlpha(DEFAULTS.waterColorAlpha);
    setWaveBgCustomColor(DEFAULTS.waveBgCustomColor);
    setWaveBgOpacity(DEFAULTS.waveBgOpacity);
    setFoamAmount(DEFAULTS.foamAmount);
    setFoamCoverage(DEFAULTS.foamCoverage);
    setFoamScale(DEFAULTS.foamScale);
    setFoamColor(DEFAULTS.foamColor);
    setDetailWaves(DEFAULTS.detailWaves);
    setDetailScale(DEFAULTS.detailScale);
    setWaterHue(DEFAULTS.waterHue);
    setWaterSat(DEFAULTS.waterSat);
    setWaterBright(DEFAULTS.waterBright);
    setSurfBright(DEFAULTS.surfBright);
    setSurfSat(DEFAULTS.surfSat);
    setTurbidity(DEFAULTS.turbidity);
    setBottomIdx(DEFAULTS.bottomIdx);
    setLeanEnabled(DEFAULTS.leanEnabled);
    setGogglesOn(DEFAULTS.gogglesOn);
    setGogglesBlur(DEFAULTS.gogglesBlur);
    setGogglesLoop(DEFAULTS.gogglesLoop);
    setGogglesIntensity(DEFAULTS.gogglesIntensity);
    setGogglesFpsCap(DEFAULTS.gogglesFpsCap);
    resetHood();
    setTargetFps(DEFAULTS.targetFps);
    setResolutionScale(DEFAULTS.resolutionScale);
    setLowGraphicsMode(DEFAULTS.lowGraphicsMode);
    setRegularWaves(DEFAULTS.regularWaves);
    setRealisticWaves(DEFAULTS.realisticWaves);
    setDyingWave(DEFAULTS.dyingWave);
    setDyingWaveAmp(DEFAULTS.dyingWaveAmp);
    setDyingWaveSpeed(DEFAULTS.dyingWaveSpeed);
    setSwellAmp(DEFAULTS.swellAmp);
    setSwellSpeed(DEFAULTS.swellSpeed);
    setRandomizeWaves(DEFAULTS.randomizeWaves);
    setWavePreset(DEFAULTS.wavePreset);
    setRegularCross(DEFAULTS.regularCross);
    setStandingWaves(DEFAULTS.standingWaves);
    setSloshWaves(DEFAULTS.sloshWaves);
    setRegularPeriod(DEFAULTS.regularPeriod);
    setWavePeak(DEFAULTS.wavePeak);
    setWaveHighQuality(DEFAULTS.waveHighQuality);
    setBackdropIdx(DEFAULTS.backdropIdx);
    setWakeLock(DEFAULTS.wakeLock);
    setCamFov(DEFAULTS.camFov);
    setCamNear(DEFAULTS.camNear);
    setCamFar(DEFAULTS.camFar);
    setWaveDir(DEFAULTS.waveDir);
    setFloorDepth(DEFAULTS.floorDepth);
    setFloorTexture(DEFAULTS.floorTexture);
    setFloorLighting(DEFAULTS.floorLighting);
    setFloorCloudsAnimated(DEFAULTS.floorCloudsAnimated);
    setDepthSineOn(DEFAULTS.depthSineOn);
    setDepthSineAmp(DEFAULTS.depthSineAmp);
    setDepthSineFreq(DEFAULTS.depthSineFreq);
    setDepthSineSpeed(DEFAULTS.depthSineSpeed);
    setDepthSineInterval(DEFAULTS.depthSineInterval);
    setDepthSinePeak(DEFAULTS.depthSinePeak);
    setDepthSineWaveform(DEFAULTS.depthSineWaveform);
    setDepthDriftSpeed(DEFAULTS.depthDriftSpeed);
    depthDriftSineBaseRef.current = DEFAULTS.depthDriftSpeed;
    setDepthDriftSineOn(DEFAULTS.depthDriftSineOn);
    setDepthDriftSineAmp(DEFAULTS.depthDriftSineAmp);
    setDepthDriftSineSpeed(DEFAULTS.depthDriftSineSpeed);
    setDepthDriftSinePhase(DEFAULTS.depthDriftSinePhase);
    depthDriftRef.current = DEFAULTS.waterLevelOffset;
    depthDriftVelRef.current = 0;
    depthDriftSineAccRef.current = 0;
    setHideWater(DEFAULTS.hideWater);
    setMidCloudsOn(DEFAULTS.midCloudsOn);
    setMidCloudsHeight(DEFAULTS.midCloudsHeight);
    setSkyCloudsOn(DEFAULTS.skyCloudsOn);
    setSkyCloudsAltitude(DEFAULTS.skyCloudsAltitude);
    resetClouds3d();
    setBottomCloudsScale(DEFAULTS.bottomCloudsScale);
    setSkyCloudsScale(DEFAULTS.skyCloudsScale);
    setCloudFadeSpeed(DEFAULTS.cloudFadeSpeed);
    resetSkypuffs();
    setSwayAmp(DEFAULTS.swayAmp);
    setSwaySpeed(DEFAULTS.swaySpeed);
    setSwayBias(DEFAULTS.swayBias);
    setSyncWaveWithSway(DEFAULTS.syncWaveWithSway);
    setSurgeAmp(DEFAULTS.surgeAmp);
    setSurgeSpeed(DEFAULTS.surgeSpeed);
    setSurgeRotationMode(DEFAULTS.surgeRotationMode);
    setSurgeRotationSpeed(DEFAULTS.surgeRotationSpeed);
    setWinds(DEFAULTS.winds);
    setWindWavesOn(DEFAULTS.windWavesOn);
    setWindWaveStrength(DEFAULTS.windWaveStrength);
    setWindSwayOn(DEFAULTS.windSwayOn);
    setWindSwayStrength(DEFAULTS.windSwayStrength);
    setWindCurrentOn(DEFAULTS.windCurrentOn);
    setWindCurrentStrength(DEFAULTS.windCurrentStrength);
    setWindSoundOn(DEFAULTS.windSoundOn);
    setWindSoundVolume(DEFAULTS.windSoundVolume);
    setWindSoundSource(DEFAULTS.windSoundSource);
    setWindAltitudeAudioOn(DEFAULTS.windAltitudeAudioOn);
    setWindUnderwaterOn(DEFAULTS.windUnderwaterOn);
    setWindUnderwaterLevel(DEFAULTS.windUnderwaterLevel);
    setWindSoundSpeed(DEFAULTS.windSoundSpeed);
    setWindSoundPitch(DEFAULTS.windSoundPitch);
    setWindKeepWaterSound(DEFAULTS.windKeepWaterSound);
    resetOpendrift();
    streamify.reset();
    airResistance.reset();
    playerV2.reset();
    cameraViews.reset();
    backdrop3d.reset();
    collision.reset();
    whirlpoolClear.reset();
    sceneMap.reset();
    roaming.reset();
    gamepad.reset();
    voice.reset();
    pip.reset();
    theremin.reset();
    synth.reset();
    chords.reset();
    hum.reset();
    bodymin.reset();
    setWorldBoundaryOn(DEFAULTS.worldBoundaryOn);
    setWorldBoundarySize(DEFAULTS.worldBoundarySize);
    setWorldBoundaryHeight(DEFAULTS.worldBoundaryHeight);
    setWorldBoundaryYExtend(DEFAULTS.worldBoundaryYExtend);
    setWaterFullWorld(DEFAULTS.waterFullWorld);
    // ÅTERSTÄLL also brings back the default scene (Strandpark2) and its
    // spawn point, same as a first start.
    setSceneId(DEFAULTS.sceneId);
    setSpawnLocationId(DEFAULTS.spawnLocationId);
    setLiveMode(DEFAULTS.liveMode);
    setReflStrength(DEFAULTS.reflStrength);
    setBottomColor(DEFAULTS.bottomColor);
    setSphereMaterial(DEFAULTS.sphereMaterial);
    setWaterCloudsOn(DEFAULTS.waterCloudsOn);
    setSphereStrength(DEFAULTS.sphereStrength);
    setRaytracedMaterial(DEFAULTS.raytracedMaterial);
    setRaytracedStrength(DEFAULTS.raytracedStrength);
    setTrochoid(DEFAULTS.trochoid);
    setHeaveSkew(DEFAULTS.heaveSkew);
    waveShape.reset();
    setCausticsOn(DEFAULTS.causticsOn);
    setChromaticAberrationOn(DEFAULTS.chromaticAberrationOn);
    setChromaticAberrationAmount(DEFAULTS.chromaticAberrationAmount);
    setBetterLightingOn(DEFAULTS.betterLightingOn);
    setLightingReflStrength(DEFAULTS.lightingReflStrength);
    setShadowsOn(DEFAULTS.shadowsOn);
    resetRetro();
    resetAnalogTv();
    setWaterGlowOn(DEFAULTS.waterGlowOn);
    setWaterGlowColor(DEFAULTS.waterGlowColor);
    setWaterGlowStrength(DEFAULTS.waterGlowStrength);
    setWaterGlowEveningOnly(DEFAULTS.waterGlowEveningOnly);
    resetDaynight();
    resetSkyLook();
    resetSnow();
    resetRain();
    resetFireworks();
    resetConfetti();
    resetNeon();
    resetAurora();
    resetUnderwaterfog();
    setCameraMode(DEFAULTS.cameraMode);
    setNoclipSpeed(DEFAULTS.noclipSpeed);
    setNoclipFallRiseSpeed(DEFAULTS.noclipFallRiseSpeed);
    setNoclipVertEaseTime(DEFAULTS.noclipVertEaseTime);
    setBodyflightAirflow(DEFAULTS.bodyflightAirflow);
    setBodyflightGravity(DEFAULTS.bodyflightGravity);
    setBodyflightHoverHeight(DEFAULTS.bodyflightHoverHeight);
    setSwingPositionY(DEFAULTS.swingPositionY);
    setSwingIntensity(DEFAULTS.swingIntensity);
    setSwingSpeed(DEFAULTS.swingSpeed);
    setSwingForwardAngle(DEFAULTS.swingForwardAngle);
    setSwingBackwardAngle(DEFAULTS.swingBackwardAngle);
    setSwingLeftAngle(DEFAULTS.swingLeftAngle);
    setSwingRightAngle(DEFAULTS.swingRightAngle);
    setSwingForwardPace(DEFAULTS.swingForwardPace);
    setSwingBackwardPace(DEFAULTS.swingBackwardPace);
    setSwingLeftPace(DEFAULTS.swingLeftPace);
    setSwingRightPace(DEFAULTS.swingRightPace);
    setSwingMirror(DEFAULTS.swingMirror);
    setSwingCameraTilt(DEFAULTS.swingCameraTilt);
    setSwingXFactor(DEFAULTS.swingXFactor);
    setSwingHeight(DEFAULTS.swingHeight);
    setSwingYWaveform(DEFAULTS.swingYWaveform);
    setSwingHook(DEFAULTS.swingHook);
    setSwingCordColor(DEFAULTS.swingCordColor);
    setSwingCordThickness(DEFAULTS.swingCordThickness);
    setSwingCordSoftness(DEFAULTS.swingCordSoftness);
    setFreakOutOn(DEFAULTS.freakOutOn);
    setFreakOutSwingAxis(DEFAULTS.freakOutSwingAxis);
    setFreakOutSwingAngle(DEFAULTS.freakOutSwingAngle);
    setFreakOutSwingAxis2(DEFAULTS.freakOutSwingAxis2);
    setFreakOutSwingAngle2(DEFAULTS.freakOutSwingAngle2);
    setFreakOutSwingSpeed(DEFAULTS.freakOutSwingSpeed);
    setFreakOutSwingLength(DEFAULTS.freakOutSwingLength);
    setFreakOutRingRadius(DEFAULTS.freakOutRingRadius);
    setFreakOutRotationOn(DEFAULTS.freakOutRotationOn);
    setFreakOutRotationAxis(DEFAULTS.freakOutRotationAxis);
    setFreakOutRotationSpeed(DEFAULTS.freakOutRotationSpeed);
    setFreakOutRotationPeakSpeed(DEFAULTS.freakOutRotationPeakSpeed);
    setFreakOutRotationRecovery(DEFAULTS.freakOutRotationRecovery);
    setFreakOutRotationOscillate(DEFAULTS.freakOutRotationOscillate);
    setFreakOutRotationOscillateSpeed(DEFAULTS.freakOutRotationOscillateSpeed);
    setFreakOutRotationOscillateEveryOther(DEFAULTS.freakOutRotationOscillateEveryOther);
    setFreakOutRotationKickOn(DEFAULTS.freakOutRotationKickOn);
    setFreakOutRotationKick(DEFAULTS.freakOutRotationKick);
    setFreakOutFloatYOffset(DEFAULTS.freakOutFloatYOffset);
    setFreakOutOverlayOn(DEFAULTS.freakOutOverlayOn);
    setFreakOutRotationDirection(DEFAULTS.freakOutRotationDirection);
    setFreakOutViewFixedHeading(DEFAULTS.freakOutViewFixedHeading);
    setFreakOutShowArm(DEFAULTS.freakOutShowArm);
    setFreakOutShowFrame(DEFAULTS.freakOutShowFrame);
    setFreakOutShowTopRing(DEFAULTS.freakOutShowTopRing);
    setFreakOutShowHub(DEFAULTS.freakOutShowHub);
    setFreakOutRingLevel(DEFAULTS.freakOutRingLevel);
    setFreakOutSeatsOn(DEFAULTS.freakOutSeatsOn);
    setFreakOutSeatCount(DEFAULTS.freakOutSeatCount);
    setFreakOutCameraSeat(DEFAULTS.freakOutCameraSeat);
    setFreakOutSeatPostLength(DEFAULTS.freakOutSeatPostLength);
    setFreakOutSeatColor(DEFAULTS.freakOutSeatColor);
    setFreakOutRingColor(DEFAULTS.freakOutRingColor);
    setFreakOutPostColor(DEFAULTS.freakOutPostColor);
    setFreakOutArmColor(DEFAULTS.freakOutArmColor);
    setFreakOutFrameColor(DEFAULTS.freakOutFrameColor);
    setSwingKeepSpeed(DEFAULTS.swingKeepSpeed);
    setSwingKeepSpeedRefHeight(DEFAULTS.swingKeepSpeedRefHeight);
    setTornadoOn(DEFAULTS.tornadoOn);
    setTornadoRadius(DEFAULTS.tornadoRadius);
    setTornadoSpeed(DEFAULTS.tornadoSpeed);
    setTornadoDirection(DEFAULTS.tornadoDirection);
    setTornadoOpening(DEFAULTS.tornadoOpening);
    setTornadoFollowCenter(DEFAULTS.tornadoFollowCenter);
    setTornadoCenterDepth(DEFAULTS.tornadoCenterDepth);
    setTornadoCameraBehavior(DEFAULTS.tornadoCameraBehavior);
    setTornadoCenterLift(DEFAULTS.tornadoCenterLift);
    setTornadoAutoResetOn(DEFAULTS.tornadoAutoResetOn);
    setTornadoAutoResetDelay(DEFAULTS.tornadoAutoResetDelay);
    setTornadoCloudOn(DEFAULTS.tornadoCloudOn);
    setTornadoCloudYOffset(DEFAULTS.tornadoCloudYOffset);
    setTornadoSequenceOn(DEFAULTS.tornadoSequenceOn);
    setTornadoSequenceDragSpeed(DEFAULTS.tornadoSequenceDragSpeed);
    setTornadoSequenceDragDuration(DEFAULTS.tornadoSequenceDragDuration);
    setTornadoSequenceStayDuration(DEFAULTS.tornadoSequenceStayDuration);
    setTornadoSequenceExitMode(DEFAULTS.tornadoSequenceExitMode);
    setTornadoSequenceExitSpeed(DEFAULTS.tornadoSequenceExitSpeed);
    setTornadoSequenceLiftHeight(DEFAULTS.tornadoSequenceLiftHeight);
    setTornadoSequencePauseDuration(DEFAULTS.tornadoSequencePauseDuration);
    setIntervalSessionOn(DEFAULTS.intervalSessionOn);
    setIntervalDuration(DEFAULTS.intervalDuration);
    setIntervalSessionType(DEFAULTS.intervalSessionType);
    setIntervalCount(DEFAULTS.intervalCount);
    setIntervalShowStats(DEFAULTS.intervalShowStats);
    setIntervalIncludeFloat(DEFAULTS.intervalIncludeFloat);
    setIntervalIncludeSwing(DEFAULTS.intervalIncludeSwing);
    setSurfaceArea(DEFAULTS.surfaceArea);
    setSwingPreset(DEFAULTS.swingPreset);
    resetTorusrings();
    // timeOfDay is intentionally left untouched.
  };

  // Applies any subset of Persisted fields present in `patch` — the shared
  // engine behind the save/load/export/import preset feature (SettingsPanel
  // .tsx's PresetControls): loading a saved preset, importing a JSON file,
  // or restoring a per-tab subset all funnel through here. Unlike
  // resetToDefaults, this *does* touch envId/envEra/envTime/surfaceId
  // (reset only restores sceneId/spawnLocationId), since a preset is meant to
  // fully recreate a saved look.
  const applySettingsPatch = (rawPatch: Partial<Persisted>) => {
    // SPEGLA MOTSATT: a single-direction swing angle/pace (voice, shortcut)
    // also sets its opposite; presets and links carry both and pass as-is.
    const patch = mirrorSwingPatch(rawPatch, rawPatch.swingMirror ?? swingMirror);
    if (patch.decorations !== undefined)
      deco.setDecorations(sanitizeDecorations(patch.decorations));
    if (patch.waveAmp !== undefined) setWaveAmp(patch.waveAmp);
    if (patch.timeOfDay !== undefined) setTimeOfDay(patch.timeOfDay);
    if (patch.waveSpeed !== undefined) setWaveSpeed(patch.waveSpeed);
    if (patch.waveFreq !== undefined) setWaveFreq(patch.waveFreq);
    if (patch.waveTravel !== undefined) setWaveTravel(patch.waveTravel);
    if (patch.bobSpeed !== undefined) setBobSpeed(patch.bobSpeed);
    if (patch.buoyAmp !== undefined) setBuoyAmp(patch.buoyAmp);
    if (patch.heightOffset !== undefined) setHeightOffset(patch.heightOffset);
    if (patch.submergeAmp !== undefined) setSubmergeAmp(patch.submergeAmp);
    if (patch.floatLift !== undefined) setFloatLift(patch.floatLift);
    if (patch.waveAnticipation !== undefined) setWaveAnticipation(patch.waveAnticipation);
    if (patch.camOffX !== undefined) setCamOffX(patch.camOffX);
    if (patch.camOffY !== undefined) setCamOffY(patch.camOffY);
    if (patch.camOffZ !== undefined) setCamOffZ(patch.camOffZ);
    if (patch.audioOn !== undefined) setAudioOn(patch.audioOn);
    if (patch.audioVol !== undefined) setAudioVol(patch.audioVol);
    if (patch.audioSyncSpeed !== undefined) setAudioSyncSpeed(patch.audioSyncSpeed);
    if (patch.audioSpatial !== undefined) setAudioSpatial(patch.audioSpatial);
    if (patch.waterSoundIdx !== undefined) setWaterSoundIdx(patch.waterSoundIdx);
    if (patch.waterColorIdx !== undefined) setWaterColorIdx(patch.waterColorIdx);
    if (patch.customWaterTypes !== undefined) {
      const nextCustomWaterTypes = sanitizeCustomWaterTypes(patch.customWaterTypes);
      setCustomWaterTypes(nextCustomWaterTypes);
      setWaterColorIdx((index) =>
        Math.max(0, Math.min(WATER_COLORS.length + nextCustomWaterTypes.length - 1, index)),
      );
    }
    if (patch.waterOpacity !== undefined) setWaterOpacity(patch.waterOpacity);
    if (patch.waterMaterialTintColor !== undefined)
      setWaterMaterialTintColor(patch.waterMaterialTintColor);
    if (patch.waterMaterialTintOpacity !== undefined)
      setWaterMaterialTintOpacity(patch.waterMaterialTintOpacity);
    if (patch.waterColorAlpha !== undefined) setWaterColorAlpha(patch.waterColorAlpha);
    if (patch.waveBgCustomColor !== undefined) setWaveBgCustomColor(patch.waveBgCustomColor);
    if (patch.waveBgOpacity !== undefined) setWaveBgOpacity(patch.waveBgOpacity);
    if (patch.foamAmount !== undefined) setFoamAmount(patch.foamAmount);
    if (patch.foamCoverage !== undefined) setFoamCoverage(patch.foamCoverage);
    if (patch.foamScale !== undefined) setFoamScale(patch.foamScale);
    if (patch.foamColor !== undefined) setFoamColor(patch.foamColor);
    if (patch.detailWaves !== undefined) setDetailWaves(patch.detailWaves);
    if (patch.detailScale !== undefined) setDetailScale(patch.detailScale);
    if (patch.waterHue !== undefined) setWaterHue(patch.waterHue);
    if (patch.waterSat !== undefined) setWaterSat(patch.waterSat);
    if (patch.waterBright !== undefined) setWaterBright(patch.waterBright);
    if (patch.surfBright !== undefined) setSurfBright(patch.surfBright);
    if (patch.surfSat !== undefined) setSurfSat(patch.surfSat);
    if (patch.turbidity !== undefined) setTurbidity(patch.turbidity);
    if (patch.bottomIdx !== undefined) setBottomIdx(patch.bottomIdx);
    if (patch.leanEnabled !== undefined) setLeanEnabled(patch.leanEnabled);
    if (patch.gogglesOn !== undefined) setGogglesOn(patch.gogglesOn);
    if (patch.gogglesBlur !== undefined) setGogglesBlur(patch.gogglesBlur);
    if (patch.gogglesLoop !== undefined) setGogglesLoop(patch.gogglesLoop);
    if (patch.gogglesIntensity !== undefined) setGogglesIntensity(patch.gogglesIntensity);
    if (patch.gogglesFpsCap !== undefined) setGogglesFpsCap(patch.gogglesFpsCap);
    patchHood(patch);
    if (patch.targetFps !== undefined) setTargetFps(patch.targetFps);
    if (patch.resolutionScale !== undefined) setResolutionScale(patch.resolutionScale);
    if (patch.lowGraphicsMode !== undefined) setLowGraphicsMode(patch.lowGraphicsMode);
    if (patch.regularWaves !== undefined) setRegularWaves(patch.regularWaves);
    if (patch.realisticWaves !== undefined) setRealisticWaves(patch.realisticWaves);
    if (patch.dyingWave !== undefined) setDyingWave(patch.dyingWave);
    if (patch.dyingWaveAmp !== undefined) setDyingWaveAmp(patch.dyingWaveAmp);
    if (patch.dyingWaveSpeed !== undefined) setDyingWaveSpeed(patch.dyingWaveSpeed);
    if (patch.swellAmp !== undefined) setSwellAmp(patch.swellAmp);
    if (patch.swellSpeed !== undefined) setSwellSpeed(patch.swellSpeed);
    if (patch.randomizeWaves !== undefined) setRandomizeWaves(patch.randomizeWaves);
    if (patch.wavePreset !== undefined) setWavePreset(patch.wavePreset);
    if (patch.regularCross !== undefined) setRegularCross(patch.regularCross);
    if (patch.standingWaves !== undefined) setStandingWaves(patch.standingWaves);
    if (patch.sloshWaves !== undefined) setSloshWaves(patch.sloshWaves);
    if (patch.regularPeriod !== undefined) setRegularPeriod(patch.regularPeriod);
    if (patch.wavePeak !== undefined) setWavePeak(patch.wavePeak);
    if (patch.waveHighQuality !== undefined) setWaveHighQuality(patch.waveHighQuality);
    if (patch.backdropIdx !== undefined) setBackdropIdx(patch.backdropIdx);
    if (patch.wakeLock !== undefined) setWakeLock(patch.wakeLock);
    if (patch.camFov !== undefined) setCamFov(patch.camFov);
    if (patch.camNear !== undefined) setCamNear(patch.camNear);
    if (patch.camFar !== undefined) setCamFar(patch.camFar);
    if (patch.waveDir !== undefined) setWaveDir(patch.waveDir);
    if (patch.floorDepth !== undefined) setFloorDepth(patch.floorDepth);
    if (patch.floorTexture !== undefined) setFloorTexture(patch.floorTexture);
    if (patch.floorLighting !== undefined) setFloorLighting(patch.floorLighting);
    if (patch.floorCloudsAnimated !== undefined) setFloorCloudsAnimated(patch.floorCloudsAnimated);
    if (patch.depthSineOn !== undefined) setDepthSineOn(patch.depthSineOn);
    if (patch.depthSineAmp !== undefined) setDepthSineAmp(patch.depthSineAmp);
    if (patch.depthSineFreq !== undefined) setDepthSineFreq(patch.depthSineFreq);
    if (patch.depthSineSpeed !== undefined) setDepthSineSpeed(patch.depthSineSpeed);
    if (patch.depthSineInterval !== undefined) setDepthSineInterval(patch.depthSineInterval);
    if (patch.depthSinePeak !== undefined) setDepthSinePeak(patch.depthSinePeak);
    if (patch.depthSineWaveform !== undefined) setDepthSineWaveform(patch.depthSineWaveform);
    if (patch.waterLevelOffset !== undefined) {
      depthDriftRef.current = patch.waterLevelOffset;
      depthDriftVelRef.current = 0;
    }
    if (patch.depthDriftSpeed !== undefined) {
      // Re-centre DRIFT SINUS on the loaded value.
      depthDriftSineBaseRef.current = patch.depthDriftSpeed;
      setDepthDriftSpeed(patch.depthDriftSpeed);
    }
    if (patch.depthDriftSineOn !== undefined) setDepthDriftSineOn(patch.depthDriftSineOn);
    if (patch.depthDriftSineAmp !== undefined) setDepthDriftSineAmp(patch.depthDriftSineAmp);
    if (patch.depthDriftSineSpeed !== undefined) setDepthDriftSineSpeed(patch.depthDriftSineSpeed);
    if (patch.depthDriftSinePhase !== undefined) setDepthDriftSinePhase(patch.depthDriftSinePhase);
    if (patch.hideWater !== undefined) setHideWater(patch.hideWater);
    if (patch.midCloudsOn !== undefined) setMidCloudsOn(patch.midCloudsOn);
    if (patch.midCloudsHeight !== undefined) setMidCloudsHeight(patch.midCloudsHeight);
    if (patch.skyCloudsOn !== undefined) setSkyCloudsOn(patch.skyCloudsOn);
    if (patch.skyCloudsAltitude !== undefined)
      setSkyCloudsAltitude(
        Math.max(
          SKY_CLOUDS_ALTITUDE_MIN,
          Math.min(SKY_CLOUDS_ALTITUDE_MAX, patch.skyCloudsAltitude),
        ),
      );
    patchClouds3d(patch);
    if (patch.bottomCloudsScale !== undefined)
      setBottomCloudsScale(clampCloudScale(patch.bottomCloudsScale, DEFAULTS.bottomCloudsScale));
    if (patch.skyCloudsScale !== undefined)
      setSkyCloudsScale(clampCloudScale(patch.skyCloudsScale, DEFAULTS.skyCloudsScale));
    if (patch.cloudFadeSpeed !== undefined) setCloudFadeSpeed(patch.cloudFadeSpeed);
    patchSkypuffs(patch);
    if (patch.swayAmp !== undefined) setSwayAmp(patch.swayAmp);
    if (patch.swaySpeed !== undefined) setSwaySpeed(patch.swaySpeed);
    if (patch.swayBias !== undefined) setSwayBias(patch.swayBias);
    if (patch.syncWaveWithSway !== undefined) setSyncWaveWithSway(patch.syncWaveWithSway);
    if (patch.surgeAmp !== undefined) setSurgeAmp(patch.surgeAmp);
    if (patch.surgeSpeed !== undefined) setSurgeSpeed(patch.surgeSpeed);
    if (patch.surgeRotationMode !== undefined) setSurgeRotationMode(patch.surgeRotationMode);
    if (patch.surgeRotationSpeed !== undefined) setSurgeRotationSpeed(patch.surgeRotationSpeed);
    if (patch.winds !== undefined) setWinds(sanitizeWinds(patch.winds));
    if (patch.windWavesOn !== undefined) setWindWavesOn(patch.windWavesOn);
    if (patch.windWaveStrength !== undefined) setWindWaveStrength(patch.windWaveStrength);
    if (patch.windSwayOn !== undefined) setWindSwayOn(patch.windSwayOn);
    if (patch.windSwayStrength !== undefined) setWindSwayStrength(patch.windSwayStrength);
    if (patch.windCurrentOn !== undefined) setWindCurrentOn(patch.windCurrentOn);
    if (patch.windCurrentStrength !== undefined) setWindCurrentStrength(patch.windCurrentStrength);
    if (patch.windSoundOn !== undefined) setWindSoundOn(patch.windSoundOn);
    if (patch.windSoundVolume !== undefined) setWindSoundVolume(patch.windSoundVolume);
    if (patch.windSoundSource !== undefined) setWindSoundSource(patch.windSoundSource);
    if (patch.windAltitudeAudioOn !== undefined) setWindAltitudeAudioOn(patch.windAltitudeAudioOn);
    if (patch.windUnderwaterOn !== undefined) setWindUnderwaterOn(patch.windUnderwaterOn);
    if (patch.windUnderwaterLevel !== undefined) setWindUnderwaterLevel(patch.windUnderwaterLevel);
    if (patch.windSoundSpeed !== undefined) setWindSoundSpeed(patch.windSoundSpeed);
    if (patch.windSoundPitch !== undefined) setWindSoundPitch(patch.windSoundPitch);
    if (patch.windKeepWaterSound !== undefined) setWindKeepWaterSound(patch.windKeepWaterSound);
    patchOpendrift(patch);
    streamify.patch(patch);
    airResistance.patch(patch);
    playerV2.patch(patch);
    cameraViews.patch(patch);
    backdrop3d.patch(patch);
    sceneTransform.patch(patch);
    collision.patch(patch);
    whirlpoolClear.patch(patch);
    sceneMap.patch(patch);
    roaming.patch(patch);
    gamepad.patch(patch);
    voice.patch(patch);
    pip.patch(patch);
    theremin.patch(patch);
    synth.patch(patch);
    chords.patch(patch);
    hum.patch(patch);
    bodymin.patch(patch);
    if (patch.worldBoundaryOn !== undefined) setWorldBoundaryOn(patch.worldBoundaryOn);
    if (patch.worldBoundarySize !== undefined) setWorldBoundarySize(patch.worldBoundarySize);
    if (patch.worldBoundaryHeight !== undefined) setWorldBoundaryHeight(patch.worldBoundaryHeight);
    if (patch.worldBoundaryYExtend !== undefined)
      setWorldBoundaryYExtend(patch.worldBoundaryYExtend);
    if (patch.waterFullWorld !== undefined) setWaterFullWorld(patch.waterFullWorld);
    if (patch.liveMode !== undefined) setLiveMode(patch.liveMode);
    if (patch.sceneId !== undefined) setSceneId(patch.sceneId);
    if (patch.envId !== undefined) setEnvId(patch.envId);
    if (patch.envEra !== undefined) setEnvEra(patch.envEra);
    if (patch.envTime !== undefined) setEnvTime(patch.envTime);
    if (patch.timeTravelBaseMs !== undefined) setTimeTravelBaseMs(patch.timeTravelBaseMs);
    if (patch.timeTravelSetAtMs !== undefined) setTimeTravelSetAtMs(patch.timeTravelSetAtMs);
    if (patch.timeSeasonalSync !== undefined) setTimeSeasonalSync(patch.timeSeasonalSync);
    if (patch.clockOn !== undefined) setClockOn(patch.clockOn);
    if (patch.surfaceId !== undefined) setSurfaceId(patch.surfaceId);
    if (patch.reflStrength !== undefined) setReflStrength(patch.reflStrength);
    if (patch.bottomColor !== undefined) setBottomColor(patch.bottomColor);
    if (patch.sphereMaterial !== undefined) setSphereMaterial(patch.sphereMaterial);
    if (patch.waterCloudsOn !== undefined) setWaterCloudsOn(patch.waterCloudsOn);
    if (patch.sphereStrength !== undefined) setSphereStrength(patch.sphereStrength);
    if (patch.raytracedMaterial !== undefined) setRaytracedMaterial(patch.raytracedMaterial);
    if (patch.raytracedStrength !== undefined) setRaytracedStrength(patch.raytracedStrength);
    if (patch.trochoid !== undefined) setTrochoid(patch.trochoid);
    if (patch.heaveSkew !== undefined) setHeaveSkew(patch.heaveSkew);
    waveShape.patch(patch);
    if (patch.causticsOn !== undefined) setCausticsOn(patch.causticsOn);
    if (patch.chromaticAberrationOn !== undefined)
      setChromaticAberrationOn(patch.chromaticAberrationOn);
    if (patch.chromaticAberrationAmount !== undefined)
      setChromaticAberrationAmount(patch.chromaticAberrationAmount);
    if (patch.betterLightingOn !== undefined) setBetterLightingOn(patch.betterLightingOn);
    if (patch.lightingReflStrength !== undefined)
      setLightingReflStrength(patch.lightingReflStrength);
    if (patch.shadowsOn !== undefined) setShadowsOn(patch.shadowsOn);
    patchRetro(patch);
    patchAnalogTv(patch);
    if (patch.waterGlowOn !== undefined) setWaterGlowOn(patch.waterGlowOn);
    if (patch.waterGlowColor !== undefined) setWaterGlowColor(patch.waterGlowColor);
    if (patch.waterGlowStrength !== undefined) setWaterGlowStrength(patch.waterGlowStrength);
    if (patch.waterGlowEveningOnly !== undefined)
      setWaterGlowEveningOnly(patch.waterGlowEveningOnly);
    patchDaynight(patch);
    if (patch.skyLook !== undefined) setSkyLook(sanitizeSkyLook(patch.skyLook));
    patchSnow(patch);
    patchRain(patch);
    patchFireworks(patch);
    patchConfetti(patch);
    patchNeon(patch);
    patchAurora(patch);
    patchUnderwaterfog(patch);
    if (patch.cameraMode !== undefined) setCameraMode(patch.cameraMode);
    if (patch.noclipSpeed !== undefined) setNoclipSpeed(patch.noclipSpeed);
    if (patch.noclipFallRiseSpeed !== undefined) setNoclipFallRiseSpeed(patch.noclipFallRiseSpeed);
    if (patch.noclipVertEaseTime !== undefined) setNoclipVertEaseTime(patch.noclipVertEaseTime);
    if (patch.bodyflightAirflow !== undefined) setBodyflightAirflow(patch.bodyflightAirflow);
    if (patch.bodyflightGravity !== undefined) setBodyflightGravity(patch.bodyflightGravity);
    if (patch.bodyflightHoverHeight !== undefined)
      setBodyflightHoverHeight(patch.bodyflightHoverHeight);
    if (patch.swingPositionY !== undefined) setSwingPositionY(patch.swingPositionY);
    if (patch.swingIntensity !== undefined) setSwingIntensity(patch.swingIntensity);
    if (patch.swingSpeed !== undefined) setSwingSpeed(patch.swingSpeed);
    if (patch.swingForwardAngle !== undefined) setSwingForwardAngle(patch.swingForwardAngle);
    if (patch.swingBackwardAngle !== undefined) setSwingBackwardAngle(patch.swingBackwardAngle);
    if (patch.swingLeftAngle !== undefined) setSwingLeftAngle(patch.swingLeftAngle);
    if (patch.swingRightAngle !== undefined) setSwingRightAngle(patch.swingRightAngle);
    if (patch.swingForwardPace !== undefined) setSwingForwardPace(patch.swingForwardPace);
    if (patch.swingBackwardPace !== undefined) setSwingBackwardPace(patch.swingBackwardPace);
    if (patch.swingLeftPace !== undefined) setSwingLeftPace(patch.swingLeftPace);
    if (patch.swingRightPace !== undefined) setSwingRightPace(patch.swingRightPace);
    if (patch.swingMirror !== undefined) setSwingMirror(patch.swingMirror);
    if (patch.swingCameraTilt !== undefined) setSwingCameraTilt(patch.swingCameraTilt);
    if (patch.swingXFactor !== undefined) setSwingXFactor(patch.swingXFactor);
    if (patch.swingHeight !== undefined) setSwingHeight(patch.swingHeight);
    if (patch.swingPreset !== undefined) setSwingPreset(patch.swingPreset);
    if (patch.swingYWaveform !== undefined) setSwingYWaveform(patch.swingYWaveform);
    if (patch.swingHook !== undefined) setSwingHook(patch.swingHook);
    if (patch.swingCordColor !== undefined) setSwingCordColor(patch.swingCordColor);
    if (patch.swingCordThickness !== undefined) setSwingCordThickness(patch.swingCordThickness);
    if (patch.swingCordSoftness !== undefined) setSwingCordSoftness(patch.swingCordSoftness);
    if (patch.freakOutOn !== undefined) setFreakOutOn(patch.freakOutOn);
    if (patch.freakOutSwingAxis !== undefined) setFreakOutSwingAxis(patch.freakOutSwingAxis);
    if (patch.freakOutSwingAngle !== undefined) setFreakOutSwingAngle(patch.freakOutSwingAngle);
    if (patch.freakOutSwingAxis2 !== undefined) setFreakOutSwingAxis2(patch.freakOutSwingAxis2);
    if (patch.freakOutSwingAngle2 !== undefined) setFreakOutSwingAngle2(patch.freakOutSwingAngle2);
    if (patch.freakOutSwingSpeed !== undefined) setFreakOutSwingSpeed(patch.freakOutSwingSpeed);
    if (patch.freakOutSwingLength !== undefined) setFreakOutSwingLength(patch.freakOutSwingLength);
    if (patch.freakOutRingRadius !== undefined) setFreakOutRingRadius(patch.freakOutRingRadius);
    if (patch.freakOutRotationOn !== undefined) setFreakOutRotationOn(patch.freakOutRotationOn);
    if (patch.freakOutRotationAxis !== undefined)
      setFreakOutRotationAxis(patch.freakOutRotationAxis);
    if (patch.freakOutRotationSpeed !== undefined)
      setFreakOutRotationSpeed(patch.freakOutRotationSpeed);
    if (patch.freakOutRotationPeakSpeed !== undefined)
      setFreakOutRotationPeakSpeed(patch.freakOutRotationPeakSpeed);
    if (patch.freakOutRotationRecovery !== undefined)
      setFreakOutRotationRecovery(patch.freakOutRotationRecovery);
    if (patch.freakOutRotationOscillate !== undefined)
      setFreakOutRotationOscillate(patch.freakOutRotationOscillate);
    if (patch.freakOutRotationOscillateSpeed !== undefined)
      setFreakOutRotationOscillateSpeed(patch.freakOutRotationOscillateSpeed);
    if (patch.freakOutRotationOscillateEveryOther !== undefined)
      setFreakOutRotationOscillateEveryOther(patch.freakOutRotationOscillateEveryOther);
    if (patch.freakOutRotationKickOn !== undefined)
      setFreakOutRotationKickOn(patch.freakOutRotationKickOn);
    if (patch.freakOutRotationKick !== undefined)
      setFreakOutRotationKick(patch.freakOutRotationKick);
    if (patch.freakOutFloatYOffset !== undefined)
      setFreakOutFloatYOffset(patch.freakOutFloatYOffset);
    if (patch.freakOutOverlayOn !== undefined) setFreakOutOverlayOn(patch.freakOutOverlayOn);
    if (patch.freakOutRotationDirection !== undefined)
      setFreakOutRotationDirection(patch.freakOutRotationDirection);
    if (patch.freakOutViewFixedHeading !== undefined)
      setFreakOutViewFixedHeading(patch.freakOutViewFixedHeading);
    if (patch.freakOutShowArm !== undefined) setFreakOutShowArm(patch.freakOutShowArm);
    if (patch.freakOutShowFrame !== undefined) setFreakOutShowFrame(patch.freakOutShowFrame);
    if (patch.freakOutShowTopRing !== undefined) setFreakOutShowTopRing(patch.freakOutShowTopRing);
    if (patch.freakOutShowHub !== undefined) setFreakOutShowHub(patch.freakOutShowHub);
    if (patch.freakOutRingLevel !== undefined) setFreakOutRingLevel(patch.freakOutRingLevel);
    if (patch.freakOutSeatsOn !== undefined) setFreakOutSeatsOn(patch.freakOutSeatsOn);
    if (patch.freakOutSeatCount !== undefined) setFreakOutSeatCount(patch.freakOutSeatCount);
    if (patch.freakOutCameraSeat !== undefined) setFreakOutCameraSeat(patch.freakOutCameraSeat);
    if (patch.freakOutSeatPostLength !== undefined)
      setFreakOutSeatPostLength(patch.freakOutSeatPostLength);
    if (patch.freakOutSeatColor !== undefined) setFreakOutSeatColor(patch.freakOutSeatColor);
    if (patch.freakOutRingColor !== undefined) setFreakOutRingColor(patch.freakOutRingColor);
    if (patch.freakOutPostColor !== undefined) setFreakOutPostColor(patch.freakOutPostColor);
    if (patch.freakOutArmColor !== undefined) setFreakOutArmColor(patch.freakOutArmColor);
    if (patch.freakOutFrameColor !== undefined) setFreakOutFrameColor(patch.freakOutFrameColor);
    if (patch.swingKeepSpeed !== undefined) setSwingKeepSpeed(patch.swingKeepSpeed);
    if (patch.swingKeepSpeedRefHeight !== undefined)
      setSwingKeepSpeedRefHeight(patch.swingKeepSpeedRefHeight);
    if (patch.tornadoOn !== undefined) setTornadoOn(patch.tornadoOn);
    if (patch.tornadoRadius !== undefined) setTornadoRadius(patch.tornadoRadius);
    if (patch.tornadoSpeed !== undefined) setTornadoSpeed(patch.tornadoSpeed);
    if (patch.tornadoDirection !== undefined) setTornadoDirection(patch.tornadoDirection);
    if (patch.tornadoOpening !== undefined) setTornadoOpening(patch.tornadoOpening);
    if (patch.tornadoFollowCenter !== undefined) setTornadoFollowCenter(patch.tornadoFollowCenter);
    if (patch.tornadoCenterDepth !== undefined) setTornadoCenterDepth(patch.tornadoCenterDepth);
    if (patch.tornadoCameraBehavior !== undefined)
      setTornadoCameraBehavior(patch.tornadoCameraBehavior);
    if (patch.tornadoCenterLift !== undefined) setTornadoCenterLift(patch.tornadoCenterLift);
    if (patch.tornadoAutoResetOn !== undefined) setTornadoAutoResetOn(patch.tornadoAutoResetOn);
    if (patch.tornadoAutoResetDelay !== undefined)
      setTornadoAutoResetDelay(patch.tornadoAutoResetDelay);
    if (patch.tornadoCloudOn !== undefined) setTornadoCloudOn(patch.tornadoCloudOn);
    if (patch.tornadoCloudYOffset !== undefined) setTornadoCloudYOffset(patch.tornadoCloudYOffset);
    if (patch.tornadoSequenceOn !== undefined) setTornadoSequenceOn(patch.tornadoSequenceOn);
    if (patch.tornadoSequenceDragSpeed !== undefined)
      setTornadoSequenceDragSpeed(patch.tornadoSequenceDragSpeed);
    if (patch.tornadoSequenceDragDuration !== undefined)
      setTornadoSequenceDragDuration(patch.tornadoSequenceDragDuration);
    if (patch.tornadoSequenceStayDuration !== undefined)
      setTornadoSequenceStayDuration(patch.tornadoSequenceStayDuration);
    if (patch.tornadoSequenceExitMode !== undefined)
      setTornadoSequenceExitMode(patch.tornadoSequenceExitMode);
    if (patch.tornadoSequenceExitSpeed !== undefined)
      setTornadoSequenceExitSpeed(patch.tornadoSequenceExitSpeed);
    if (patch.tornadoSequenceLiftHeight !== undefined)
      setTornadoSequenceLiftHeight(patch.tornadoSequenceLiftHeight);
    if (patch.tornadoSequencePauseDuration !== undefined)
      setTornadoSequencePauseDuration(patch.tornadoSequencePauseDuration);
    if (patch.intervalSessionOn !== undefined) setIntervalSessionOn(patch.intervalSessionOn);
    if (patch.intervalDuration !== undefined) setIntervalDuration(patch.intervalDuration);
    if (patch.intervalSessionType !== undefined) setIntervalSessionType(patch.intervalSessionType);
    if (patch.intervalCount !== undefined) setIntervalCount(patch.intervalCount);
    if (patch.intervalShowStats !== undefined) setIntervalShowStats(patch.intervalShowStats);
    if (patch.intervalIncludeFloat !== undefined)
      setIntervalIncludeFloat(patch.intervalIncludeFloat);
    if (patch.intervalIncludeSwing !== undefined)
      setIntervalIncludeSwing(patch.intervalIncludeSwing);
    if (patch.surfaceArea !== undefined) setSurfaceArea(patch.surfaceArea);
    patchTorusrings(patch);
  };

  // Which Persisted fields a given preset scope owns — "all" is every field
  // the settings dialog exposes, a tab id is just that tab's fields.
  const fieldsForScope = (scope: PresetScope): (keyof Persisted)[] =>
    scope === "all" ? PRESET_ALL_FIELDS : PRESET_TAB_FIELDS[scope];

  // Restricts an arbitrary (e.g. imported/loaded) data object down to the
  // fields `scope` actually owns, dropping anything else it might contain.
  const filterToScope = (scope: PresetScope, data: Record<string, unknown>): Partial<Persisted> => {
    const allowed = new Set<string>(fieldsForScope(scope));
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (allowed.has(k)) patch[k] = v;
    }
    return patch as Partial<Persisted>;
  };

  // Shown when an export couldn't be written (cancelling the picker isn't
  // a failure and shows nothing).
  const alertExportFailed = (err?: unknown) =>
    window.alert(
      t(isAppUpdateRequired(err) ? "presets.exportNeedsAppUpdate" : "presets.exportFailed"),
    );

  // EXPORTERA: downloads the current settings (all tabs, or just one) as a
  // JSON file via the File API.
  const exportSettingsFile = (scope: PresetScope) => {
    recordAuditSnapshot("export", true);
    const snapshot = buildPersistedSnapshot();
    const data = pickFields(snapshot, fieldsForScope(scope));
    const payload = buildPresetFilePayload(scope, data);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    void downloadJsonFile(`aquafulness-${scope}-preset-${stamp}.json`, payload, alertExportFailed);
  };

  // IMPORTERA: reads a JSON file (dropped via the File API's file picker)
  // and applies whichever of its fields belong to `scope`.
  const importSettingsFile = async (scope: PresetScope, file: File) => {
    try {
      const raw = await readJsonFile(file);
      const data = extractPresetData(raw);
      if (!data) throw new Error("invalid preset file");
      applySettingsPatch(filterToScope(scope, data));
    } catch {
      window.alert(t("presets.invalidPresetFile"));
    }
  };

  // SPARA: saves the current settings (all tabs, or just one) as a named
  // preset in localStorage, for later one-click recall via LÄS IN.
  const savePresetAs = (scope: PresetScope, name: string) => {
    const snapshot = buildPersistedSnapshot();
    const data = pickFields(snapshot, fieldsForScope(scope)) as Record<string, unknown>;
    setSavedPresets((list) => addSavedPreset(list, name, scope, data));
  };

  // LÄS IN: applies a previously saved named preset.
  const loadSavedPreset = (id: string) => {
    const preset = savedPresets.find((p) => p.id === id);
    if (!preset) return;
    applySettingsPatch(filterToScope(preset.scope, preset.data));
  };

  // RADERA: removes a previously saved named preset.
  const deleteSavedPreset = (id: string) => {
    setSavedPresets((list) => removeSavedPreset(list, id));
  };

  // Scenery preset save/load/delete (see src/lib/sceneryPresets.ts) — the
  // narrower {sceneId, envId, envEra, envTime, surfaceId} bundle backing the
  // ScenerySelectorDialog. Loading one reuses applySettingsPatch (defined
  // above) directly, since SceneryData is already a valid Partial<Persisted>.
  const saveSceneryPresetAs = (name: string) => {
    const data: SceneryData = { sceneId, envId, envEra, envTime, surfaceId };
    setSavedSceneryPresets((list) => addSavedSceneryPreset(list, name, data));
  };
  const loadSceneryPreset = (data: SceneryData) => {
    applySettingsPatch(data);
  };
  const deleteSceneryPreset = (id: string) => {
    setSavedSceneryPresets((list) => removeSavedSceneryPreset(list, id));
  };

  // The runtime-only half of a full "state" save/load (as opposed to a
  // parameters-only preset above): the player's live position/look and the
  // STRÖM/SVAJ world-space direction vectors. None of these are part of
  // Persisted — they're deliberately ref-only/runtime state (see
  // driftWorldRef/swayWorldRef and CAMERA_STORAGE_KEY's separate pose
  // autosave) — so a full state save has to capture them separately.
  const buildRuntimeSnapshot = (): RuntimeState => ({
    camera: {
      x: posRef.current.x,
      y: posRef.current.y,
      z: posRef.current.z,
      yaw: yawRef.current,
      pitch: pitchRef.current,
    },
    driftDir: { x: driftWorldRef.current.x, z: driftWorldRef.current.z },
    swayDir: { x: swayWorldRef.current.x, z: swayWorldRef.current.z },
    noclipDriftDir: { x: noclipDriftWorldRef.current.x, z: noclipDriftWorldRef.current.z },
    noclipVertDrift: { x: vertStickRef.current.x, y: vertStickRef.current.y },
    surgeDir: { x: surgeWorldRef.current.x, z: surgeWorldRef.current.z },
  });

  const applyRuntimeState = (runtime: RuntimeState) => {
    collisionRef.current?.reset();
    posRef.current.x = runtime.camera.x;
    posRef.current.y = runtime.camera.y;
    posRef.current.z = runtime.camera.z;
    yawRef.current = runtime.camera.yaw;
    pitchRef.current = runtime.camera.pitch;
    saveCameraPose({
      x: posRef.current.x,
      y: posRef.current.y,
      z: posRef.current.z,
      yaw: yawRef.current,
      pitch: pitchRef.current,
    });

    driftWorldRef.current = runtime.driftDir;
    const driftDisp = worldXZToPad(runtime.driftDir.x, runtime.driftDir.z, yawRef.current);
    driftDisplayRef.current = driftDisp;
    setDriftStick(driftDisp);

    swayWorldRef.current = runtime.swayDir;
    const swayDisp = worldXZToPad(runtime.swayDir.x, runtime.swayDir.z, yawRef.current);
    swayDisplayRef.current = swayDisp;
    setSwayStick(swayDisp);

    if (runtime.noclipDriftDir) {
      noclipDriftWorldRef.current = runtime.noclipDriftDir;
      const noclipDriftDisp = worldXZToPad(
        runtime.noclipDriftDir.x,
        runtime.noclipDriftDir.z,
        yawRef.current,
      );
      noclipDriftDisplayRef.current = noclipDriftDisp;
      setNoclipDriftStick(noclipDriftDisp);
    }
    if (runtime.noclipVertDrift) {
      vertStickRef.current = runtime.noclipVertDrift;
      setVertStick(runtime.noclipVertDrift);
    }
    if (runtime.surgeDir) {
      surgeWorldRef.current = runtime.surgeDir;
      surgeAngleRef.current = Math.atan2(runtime.surgeDir.x, runtime.surgeDir.z);
      const surgeDisp = worldXZToPad(runtime.surgeDir.x, runtime.surgeDir.z, yawRef.current);
      surgeDisplayRef.current = surgeDisp;
      setSurgeStick(surgeDisp);
    }
  };

  // A full state snapshot is every settings field (like an "all"-scope
  // preset) plus the runtime snapshot above, flattened into one object with
  // the runtime piece nested under "runtime" so import can tell them apart.
  const buildFullStateSnapshot = (): Record<string, unknown> => ({
    ...pickFields(buildPersistedSnapshot(), PRESET_ALL_FIELDS),
    runtime: buildRuntimeSnapshot(),
  });

  const recordAuditSnapshot = (reason: AuditReason, force = false) => {
    auditTrail.record(buildFullStateSnapshot(), reason, { force });
  };
  auditRecordRef.current = recordAuditSnapshot;

  useEffect(() => {
    auditRecordRef.current("session", true);
    // The automatic snapshot waits for an idle moment between frames
    // (at most 2 s late) instead of landing in the middle of one.
    const idle = onIdle();
    const interval = window.setInterval(
      () => idle.schedule(() => auditRecordRef.current("automatic")),
      10_000,
    );
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") auditRecordRef.current("resume", true);
      // Hidden: take it now, while IndexedDB still has time to finish the
      // write (pagehide below may be too late on mobile).
      else auditRecordRef.current("automatic");
    };
    const onPageHide = () => auditRecordRef.current("automatic", true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(interval);
      idle.cancel();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  // Applies a full state object: every recognized Persisted field, plus
  // (if present and well-formed) the runtime position/look/current/sway.
  const applyFullState = (data: Record<string, unknown>) => {
    const { runtime, ...settingsData } = data;
    applySettingsPatch(filterToScope("all", settingsData));
    if (isValidRuntimeState(runtime)) applyRuntimeState(runtime);
  };

  // TILLSTÅND EXPORTERA: downloads the full live state (settings + player
  // position/look + current/sway) as a JSON file via the File API.
  const exportStateFile = () => {
    recordAuditSnapshot("export", true);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    void downloadJsonFile(
      `aquafulness-state-${stamp}.json`,
      buildStateFilePayload(buildFullStateSnapshot()),
      alertExportFailed,
    );
  };

  // TILLSTÅND IMPORTERA: reads a JSON state file and applies it in full.
  const importStateFile = async (file: File) => {
    try {
      const raw = await readJsonFile(file);
      const data = extractStateData(raw);
      if (!data) throw new Error("invalid state file");
      applyFullState(data);
    } catch {
      window.alert(t("presets.invalidStateFile"));
    }
  };

  // TILLSTÅND SPARA: saves the full live state as a named entry in
  // localStorage, for later one-click recall via LÄS IN.
  const saveStateAs = (name: string) => {
    setSavedStates((list) => addSavedState(list, name, buildFullStateSnapshot()));
  };

  // TILLSTÅND LÄS IN: applies a previously saved named state.
  const loadSavedStateById = (id: string) => {
    const state = savedStates.find((s) => s.id === id);
    if (!state) return;
    applyFullState(state.data);
  };

  // TILLSTÅND RADERA: removes a previously saved named state.
  const deleteSavedState = (id: string) => {
    setSavedStates((list) => removeSavedState(list, id));
  };

  const nameAuditSnapshot = (id: string, name: string) => auditTrail.rename(id, name);
  const loadAuditSnapshot = (id: string) => {
    const entry = auditTrail.find(id);
    if (entry) applyFullState(entry.data);
  };
  const exportAuditHistory = () => {
    recordAuditSnapshot("export", true);
    const entries = auditTrail.getEntries();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    void downloadJsonFile(
      `aquafulness-audit-trail-${stamp}.json`,
      buildAuditTrailFile(entries),
      alertExportFailed,
    );
  };

  // EXPORTERA ALLA SPARADE: every named preset, full state and scenery
  // preset saved on this device in one file (src/lib/presets.ts's library
  // file kind).
  const exportLibraryFile = () => {
    recordAuditSnapshot("export", true);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    void downloadJsonFile(
      `aquafulness-saved-${stamp}.json`,
      buildLibraryFilePayload({
        presets: savedPresets,
        states: savedStates,
        scenery: savedSceneryPresets,
      }),
      alertExportFailed,
    );
  };

  // IMPORTERA ALLA SPARADE: adds the entries of a library file to the saved
  // lists (without touching the live settings). Also accepts a single preset
  // or state file, which is applied like its own IMPORTERA button would.
  const importLibraryFile = async (file: File) => {
    try {
      const raw = await readJsonFile(file);
      const library = extractLibraryData(raw);
      if (!library) {
        const kind = (raw as { app?: unknown } | null)?.app;
        if (kind === "aquafulness-state") return importStateFile(file);
        if (kind === "aquafulness-preset") {
          const scope = (raw as { scope?: PresetScope }).scope ?? "all";
          return importSettingsFile(scope, file);
        }
        throw new Error("invalid library file");
      }
      setSavedPresets((list) => replaceSavedPresets(mergeById(list, library.presets)));
      setSavedStates((list) => replaceSavedStates(mergeById(list, library.states)));
      setSavedSceneryPresets((list) =>
        replaceSavedSceneryPresets(
          mergeById(list, library.scenery as unknown as SavedSceneryPreset[]),
        ),
      );
      window.alert(
        t("presets.libraryImported", {
          count: library.presets.length + library.states.length + library.scenery.length,
        }),
      );
    } catch {
      window.alert(t("presets.invalidLibraryFile"));
    }
  };

  // DELA BADLÄNK: encodes every setting (same field set as an "all"-scope
  // preset) plus the camera's live position/look, and an optional title/
  // description meant for the link's Open Graph preview, into a single
  // base62 string — no server round trip, the URL alone fully recreates
  // this bath (see src/lib/shareState.ts and routes/bathing.$payload.tsx,
  // which decodes it back and seeds STORAGE_KEY/CAMERA_STORAGE_KEY before
  // this same component mounts again).
  const buildBathLink = async (title: string, description: string): Promise<string> => {
    recordAuditSnapshot("share", true);
    const payload: BathPayload = {
      v: 1,
      s: {
        ...(pickFields(buildPersistedSnapshot(), PRESET_ALL_FIELDS) as Record<string, unknown>),
        // DEKORATIONER: only this scene's embedded models — a model stored
        // on this device ("local:") can't open anywhere else.
        decorations: decorationsForLink(deco.decorations, deco.sceneKey).decorations,
        // SCENPLACERING: only this scene's placement override.
        sceneTransformOverrides: overridesForScene(
          sceneTransform.values.sceneTransformOverrides,
          sceneId,
        ),
      },
      c: {
        x: posRef.current.x,
        y: posRef.current.y,
        z: posRef.current.z,
        yaw: yawRef.current,
        pitch: pitchRef.current,
      },
    };
    const trimmedTitle = title.trim().slice(0, BATH_TITLE_MAX_LENGTH);
    const trimmedDescription = description.trim().slice(0, BATH_DESCRIPTION_MAX_LENGTH);
    if (trimmedTitle) payload.t = trimmedTitle;
    if (trimmedDescription) payload.d = trimmedDescription;
    const encoded = await encodeStateToBase62(payload);
    // Always the public site, never window.location.origin: inside the app
    // that's the WebView's https://localhost, which is useless to anyone
    // else. The site's App Links open the link straight in the app for
    // people who have it installed.
    return buildBathUrl(PUBLIC_APP_URL, encoded);
  };

  // VÅGPRESET: applies a bundle of wave-only settings in one step (see
  // WAVE_PRESETS above) — everything else (camera, water color,
  // environment, ...) is left untouched, unlike the full resetToDefaults().
  const applyWavePreset = (preset: WavePresetName) => {
    const p = WAVE_PRESETS[preset];
    setWavePreset(preset);
    setWaveAmp(p.waveAmp);
    setWaveSpeed(p.waveSpeed);
    setWaveFreq(p.waveFreq);
    setWaveTravel(p.waveTravel);
    setRegularWaves(p.regularWaves);
    setRealisticWaves(p.realisticWaves);
    setDyingWave(p.dyingWave);
    setDyingWaveAmp(p.dyingWaveAmp);
    setDyingWaveSpeed(p.dyingWaveSpeed);
    setSwellAmp(p.swellAmp);
    setSwellSpeed(p.swellSpeed);
    setRegularCross(p.regularCross);
    setStandingWaves(p.standingWaves);
    setSloshWaves(p.sloshWaves);
    setRegularPeriod(p.regularPeriod);
    setWavePeak(p.wavePeak);
  };

  // Jump the camera back to the last autosaved free-roam position/look
  // direction. Reads localStorage fresh (rather than a stale ref) so it
  // always restores whatever was most recently saved, including from a
  // previous page load.
  const restoreCameraPosition = () => {
    const saved = loadCameraPose();
    if (!saved) return;
    collisionRef.current?.reset();
    posRef.current.x = saved.x;
    posRef.current.z = saved.z;
    if (typeof saved.y === "number") posRef.current.y = saved.y;
    yawRef.current = saved.yaw;
    pitchRef.current = saved.pitch;
  };

  // The built-in apps of the camera modes and features (src/apps/swimmer ...
  // ride): their shutdown leaves the mode / switches the feature off. The host
  // announces every app's state when the scene is built, so a saved bath with
  // a disabled mode or feature is corrected right away.
  useEffect(() => {
    const offs = (Object.entries(MODE_APP_ID) as [CameraMode, string][]).map(([mode, id]) =>
      onAppLifecycle(id, (e) => {
        if (e === "shutdown" && mode !== "float")
          setCameraModeRaw((m) => (m === mode ? "float" : m));
      }),
    );
    offs.push(
      onAppLifecycle(TORNADO_APP_ID, (e) => e === "shutdown" && setTornadoOn(false)),
      onAppLifecycle(RIDE_APP_ID, (e) => e === "shutdown" && setFreakOutOn(false)),
    );
    return () => offs.forEach((off) => off());
  }, []);

  // Cycle through the camera movement schemes that are switched on.
  const cycleCameraMode = (dir: number) => {
    const idx = enabledCameraModes.indexOf(cameraMode);
    const n = enabledCameraModes.length;
    if (n === 0) return;
    setCameraMode(enabledCameraModes[(idx + dir + n) % n]);
  };

  // GAMEPAD button actions that change React state, called from the render
  // loop on the frame a button goes down (apps/gamepad/GamepadMapper.ts).
  // Rebuilt every render so they see the current mode list.
  const gamepadActionsRef = useRef<(a: GamepadAction) => void>(() => {});
  gamepadActionsRef.current = (a: GamepadAction) => {
    if (a === "toggleSettings") setSettingsOpen((v) => !v);
    // The camera mode buttons are disabled while an interval session drives the mode.
    else if (a === "nextMode" && !intervalSessionOn) cycleCameraMode(1);
    else if (a === "prevMode" && !intervalSessionOn) cycleCameraMode(-1);
  };

  // ROAMING gesture actions (apps/roaming/gestures.ts): the camera gestures
  // and any other motion mapped to a one-shot action raise / lower the waves,
  // turn them, or change the sway. Called from the render loop; rebuilt every
  // render so the step sizes and limits are current.
  const roamingActionsRef = useRef<(a: RoamingPressAction) => void>(() => {});
  roamingActionsRef.current = (a: RoamingPressAction) => {
    const r = roaming.values;
    const wrap = (deg: number) => ((deg % 360) + 360) % 360;
    const swayBearing = () => worldXZBearing(swayWorldRef.current.x, swayWorldRef.current.z);
    switch (a) {
      case "waveHeightUp":
        setWaveAmp((v) => Math.min(mx("waveAmp"), +(v + r.roamingWaveAmpStep).toFixed(2)));
        break;
      case "waveHeightDown":
        setWaveAmp((v) => Math.max(0, +(v - r.roamingWaveAmpStep).toFixed(2)));
        break;
      case "waveDirLeft":
        setWaveDir((v) => wrap(v - r.roamingWaveDirStep));
        break;
      case "waveDirRight":
        setWaveDir((v) => wrap(v + r.roamingWaveDirStep));
        break;
      case "swayMore":
        setSwayAmp((v) => Math.min(mx("swayAmp"), +(v + r.roamingSwayStep).toFixed(2)));
        break;
      case "swayLess":
        setSwayAmp((v) => Math.max(0, +(v - r.roamingSwayStep).toFixed(2)));
        break;
      case "swayDirLeft":
        setStickBearing(
          swayWorldRef,
          swayDisplayRef,
          setSwayStick,
          wrap(swayBearing() - r.roamingSwayDirStep),
        );
        break;
      case "swayDirRight":
        setStickBearing(
          swayWorldRef,
          swayDisplayRef,
          setSwayStick,
          wrap(swayBearing() + r.roamingSwayDirStep),
        );
        break;
    }
  };

  // GUNGA BEHÅLL TEMPO: turning it on remembers the current GUNGA HÖJD as
  // the reference the swing's tempo is held at — see swingOmegaNow below.
  const setSwingKeepSpeedOn = (on: boolean) => {
    if (on) setSwingKeepSpeedRefHeight(swingHeightRef.current);
    setSwingKeepSpeed(on);
  };

  // NIVÅ RESET: brings the water level itself back to baseline, separate
  // from the LEVEL DRIFT dial's own reset (which only zeroes the rate, so
  // the level stays wherever it drifted to). Snaps the accumulated offset,
  // its eased velocity and DRIFT SINUS's phase back to 0 together — leaving
  // the velocity alone would just carry the level straight off again.
  const resetDepthLevel = () => {
    depthDriftVelRef.current = 0;
    depthDriftRef.current = 0;
    depthDriftSineAccRef.current = 0;
  };

  // Sky-swing's starting height: a fixed preset snaps GUNGA POSITION Y to a
  // sane value immediately; "custom" just marks the dial as freely user-set.
  const applySwingPreset = (preset: SwingPreset) => {
    setSwingPreset(preset);
    if (preset === "water") setSwingPositionY(12);
    else if (preset === "clouds") setSwingPositionY(Math.round(skyCloudsAltitude));
  };
  const cycleSwingPreset = (dir: number) => {
    const idx = SWING_PRESETS.indexOf(swingPreset);
    applySwingPreset(SWING_PRESETS[(idx + dir + SWING_PRESETS.length) % SWING_PRESETS.length]);
  };
  const cycleSwingYWaveform = (dir: number) => {
    const idx = SWING_Y_WAVEFORMS.indexOf(swingYWaveform);
    setSwingYWaveform(
      SWING_Y_WAVEFORMS[(idx + dir + SWING_Y_WAVEFORMS.length) % SWING_Y_WAVEFORMS.length],
    );
  };
  const cycleDepthSineWaveform = (dir: number) => {
    const idx = DEPTH_SINE_WAVEFORMS.indexOf(depthSineWaveform);
    setDepthSineWaveform(
      DEPTH_SINE_WAVEFORMS[(idx + dir + DEPTH_SINE_WAVEFORMS.length) % DEPTH_SINE_WAVEFORMS.length],
    );
  };

  // Step through the available scenes, including an "AV" (no model) slot.
  const cycleScene = (dir: number) => {
    const options: (string | null)[] = [null, ...scenes.map((s) => s.id)];
    const cur = options.indexOf(sceneId ?? null);
    const idx = cur < 0 ? 0 : cur;
    const next = (idx + dir + options.length) % options.length;
    setSceneId(options[next]);
  };

  // Currently selected spawn location (never empty — spawnLocations always
  // carries at least the {0,0,0} fallback, see resolveSpawnLocations).
  const curSpawnLocation =
    spawnLocations.find((l) => l.id === spawnLocationId) ??
    spawnLocations[0] ??
    DEFAULT_SPAWN_LOCATION;

  // Step through the current scene's named spawn locations.
  const cycleSpawnLocation = (dir: number) => {
    const idx = spawnLocations.findIndex((l) => l.id === curSpawnLocation.id);
    const next = ((idx < 0 ? 0 : idx) + dir + spawnLocations.length) % spawnLocations.length;
    setSpawnLocationId(spawnLocations[next].id);
  };

  // Teleport the player to the currently selected spawn location, persisting
  // the new pose immediately (mirrors applyRuntimeState below) so it survives
  // a reload even before the next autosave tick.
  const respawn = () => {
    collisionRef.current?.reset();
    const loc = curSpawnLocation;
    posRef.current.x = loc.x;
    posRef.current.y = loc.y;
    posRef.current.z = loc.z;
    yawRef.current = loc.yaw;
    pitchRef.current = 0;
    camYRef.current = loc.y;
    saveCameraPose({ x: loc.x, y: loc.y, z: loc.z, yaw: loc.yaw, pitch: 0 });
  };

  // KARTA (apps/scene-map): the top-down scene map. Opening it draws the
  // scene as it is placed now (SCENPLACERING, decorations) from straight
  // above; picking a spot moves the player there like respawn does. World
  // coordinates throughout, so spawn points and scene placement line up.
  const sceneMapAppOn = useAppEnabled(appFlags, "scene-map");
  const [sceneMapSnapshot, setSceneMapSnapshot] = useState<SceneMapSnapshot | null>(null);
  // The latest render, kept after the full map closes: the mini map shows it.
  const [sceneMapLastSnapshot, setSceneMapLastSnapshot] = useState<SceneMapSnapshot | null>(null);
  const sceneMapMiniOn = sceneMapAppOn && sceneMap.values.sceneMapMini;
  const sceneMapButtonSpot = pickOption(
    SCENE_MAP_BUTTON_SPOTS,
    sceneMap.values.sceneMapButtonSpot,
    "topbar",
  );
  const toggleSceneMap = () => (sceneMapSnapshot ? setSceneMapSnapshot(null) : openSceneMap());
  const renderSceneMapSnapshot = (): SceneMapSnapshot => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const model = modelRef.current;
    const deco = scene?.children.find((c) => c.name === "decorations") ?? null;
    const keep = [model, deco].filter((o): o is THREE.Object3D => !!o);
    const bounds = sceneBoundsXZ(keep);
    const p = posRef.current;
    const frame = computeMapFrame(bounds, [
      { x: p.x, z: p.z },
      ...spawnLocations.map((l) => ({ x: l.x, z: l.z })),
    ]);
    const url =
      scene && renderer && model && bounds
        ? renderTopDown(renderer, scene, keep, frame, bounds)
        : null;
    return { url, frame };
  };
  const drawSceneMap = () => {
    const snap = renderSceneMapSnapshot();
    setSceneMapSnapshot(snap);
    setSceneMapLastSnapshot(snap);
  };
  const openSceneMap = () => {
    setSettingsOpen(false);
    drawSceneMap();
  };
  const getSceneMapPlayer = useCallback(
    () => ({ x: posRef.current.x, z: posRef.current.z, yaw: yawRef.current }),
    [],
  );
  const moveWithSceneMap = (to: { x: number; z: number; yaw?: number }) => {
    collisionRef.current?.reset();
    let y = posRef.current.y;
    if (sceneMap.values.sceneMapHeight === "top") {
      const objs = [modelRef.current, sceneRef.current?.getObjectByName("decorations")].filter(
        (o): o is THREE.Object3D => !!o,
      );
      const top = topSurfaceY(objs, to.x, to.z);
      // Eyes a standing height above the surface; the water line otherwise.
      y = top === null ? 0 : top + 1.7;
      camYRef.current = y;
    }
    posRef.current.x = to.x;
    posRef.current.y = y;
    posRef.current.z = to.z;
    if (to.yaw !== undefined) yawRef.current = to.yaw;
    saveCameraPose({ x: to.x, y, z: to.z, yaw: yawRef.current, pitch: pitchRef.current });
    setSceneMapSnapshot(null);
  };

  // Currently selected environment / era / time objects (null when unset).
  const curEnv = environments.find((e) => e.id === envId) ?? null;
  const curEra = curEnv?.eras.find((er) => er.id === envEra) ?? null;
  const curTime = curEra?.times.find((tm) => tm.id === envTime) ?? null;

  // DYGNSBYTE: with both a day and a night skybox in the current era, the
  // backdrop follows TIMEOFDAY (both are loaded and cross-faded in the render
  // loop) rather than the picked time snapping TIMEOFDAY to its skybox.
  const envDayNightPair = envDayNightAutoOn && hasDayNightPair(curEra?.times);
  // Picking DAG/NATT by hand then moves TIMEOFDAY to that skybox's own time,
  // so the pick still does what it says (falling back to midnight/noon if
  // the manifest's time would land on the other side of the cross-fade).
  const selectEnvTime: Dispatch<SetStateAction<string | null>> = (action) => {
    const next = typeof action === "function" ? action(envTime) : action;
    setEnvTime(next);
    if (!envDayNightPair || (next !== DAY_TIME_ID && next !== NIGHT_TIME_ID)) return;
    const night = next === NIGHT_TIME_ID;
    const ref = night ? envNightRefTodRef.current : envRefTodRef.current;
    setTimeOfDay(nightBackdropMix(ref) >= 0.5 === night ? ref : night ? 0 : 0.5);
  };
  // ...and the picker keeps showing whichever skybox currently dominates.
  useEffect(() => {
    if (!envDayNightPair) return;
    const want = nightBackdropMix(timeOfDay) >= 0.5 ? NIGHT_TIME_ID : DAY_TIME_ID;
    if (envTime !== want) setEnvTime(want);
  }, [envDayNightPair, timeOfDay, envTime]);

  // Selecting an environment cascades to its first era + time.
  const applyEnv = (id: string | null) => {
    if (!id) {
      setEnvId(null);
      setEnvEra(null);
      setEnvTime(null);
      return;
    }
    const env = environments.find((e) => e.id === id) ?? null;
    const era = env?.eras[0] ?? null;
    setEnvId(id);
    setEnvEra(era?.id ?? null);
    setEnvTime(era?.times[0]?.id ?? null);
  };

  // Step through environments, including an "AV" (procedural sky) slot.
  const cycleEnv = (dir: number) => {
    const options: (string | null)[] = [null, ...environments.map((e) => e.id)];
    const cur = options.indexOf(envId ?? null);
    const idx = cur < 0 ? 0 : cur;
    applyEnv(options[(idx + dir + options.length) % options.length]);
  };

  // Selecting an era (directly, e.g. from a dropdown) cascades to its first time.
  const applyEra = (id: string) => {
    const era = curEnv?.eras.find((e) => e.id === id);
    setEnvEra(id);
    setEnvTime(era?.times[0]?.id ?? null);
  };
  const cycleEra = (dir: number) => {
    if (!curEnv || curEnv.eras.length === 0) return;
    const eras = curEnv.eras;
    const i = Math.max(
      0,
      eras.findIndex((e) => e.id === envEra),
    );
    applyEra(eras[(i + dir + eras.length) % eras.length].id);
  };

  const cycleTime = (dir: number) => {
    if (!curEra || curEra.times.length === 0) return;
    const times = curEra.times;
    const i = Math.max(
      0,
      times.findIndex((t) => t.id === envTime),
    );
    selectEnvTime(times[(i + dir + times.length) % times.length].id);
  };

  // DATE & TIME TRAVEL: advance the simulated clock (real
  // time, or a time-traveled date ticking forward from wherever it was
  // pinned — see simulatedDate()), optionally sync TIMEOFDAY to that date's
  // real northern-hemisphere sunrise/sunset, and gate the current
  // environment's era to its futuristic look once the simulated year passes
  // FUTURISTIC_YEAR (only for environments that actually have a "future"
  // era, and never overriding an era the user picked by hand). Tick each
  // second so the timeline also follows accelerated time.
  //
  // Gated by CLOCK_DISABLED_FOR_PERF_TEST above (a dev-only perf kill
  // switch) and by clockOn (the user-facing setting that turns the whole
  // feature off — see its Settings-type comment) — either disables this,
  // along with the clock button/dialog in the HUD.
  useEffect(() => {
    if (CLOCK_DISABLED_FOR_PERF_TEST || !clockOn) return;
    const tick = () => {
      const date = simulatedDate(timeTravelBaseMs, timeTravelSetAtMs, dayNightClockSpeed);
      setSimNow(date);

      if (timeSeasonalSync) {
        setTimeOfDay(northernHemisphereTimeOfDay(date));
      }

      const env = environments.find((e) => e.id === envId);
      const wantFuturistic = isFuturisticYear(date);
      const hasFutureEra = env?.eras.some((e) => e.id === "future") ?? false;
      const hasPresentEra = env?.eras.some((e) => e.id === "present") ?? false;
      if (wantFuturistic && hasFutureEra && envEra !== "future") {
        autoFuturisticEraRef.current = true;
        setEnvEra("future");
        setEnvTime((prev) => {
          const era = env?.eras.find((e) => e.id === "future");
          return era?.times.some((tm) => tm.id === prev) ? prev : (era?.times[0]?.id ?? prev);
        });
      } else if (!wantFuturistic && autoFuturisticEraRef.current && envEra === "future") {
        autoFuturisticEraRef.current = false;
        const fallback = hasPresentEra ? "present" : (env?.eras[0]?.id ?? null);
        if (fallback) {
          setEnvEra(fallback);
          setEnvTime((prev) => {
            const era = env?.eras.find((e) => e.id === fallback);
            return era?.times.some((tm) => tm.id === prev) ? prev : (era?.times[0]?.id ?? prev);
          });
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 1_000);
    return () => window.clearInterval(id);
  }, [
    timeTravelBaseMs,
    timeTravelSetAtMs,
    timeSeasonalSync,
    dayNightClockSpeed,
    clockOn,
    environments,
    envId,
    envEra,
  ]);

  const cycleSurface = (dir: number) => {
    setSurfaceId(cycleWaterReflection(surfaceId, surfaces, dir));
  };

  // Push the effective reflection blend (surface base × live strength) into the
  // water shader. Cheap and idempotent; called on surface load and dial change.
  const applyReflMix = () => {
    const u = waterUniformsRef.current;
    if (!u) return;
    u.uReflMix.value = lowGraphicsModeRef.current
      ? 0
      : Math.max(0, Math.min(1, reflBaseRef.current * reflStrengthRef.current));
  };

  // The built-in WATER_SOUNDS tracks, plus every installed app's own audio
  // tracks appended after them — waterSoundIdx stays a plain array index
  // (rather than becoming a catalog-style string id like sceneId/surfaceId)
  // since the 3 built-ins never change position, so old persisted indices
  // keep pointing at the same track even as apps contribute more entries
  // after them.
  const allWaterSounds = useMemo(
    () => [...WATER_SOUNDS, ...appAudioTracks.map((a) => ({ id: a.id, url: a.url, name: a.name }))],
    [appAudioTracks],
  );
  // The audio effect below only needs to rebuild when the currently-selected
  // track's URL actually changes — not whenever allWaterSounds gets a new
  // array reference (e.g. the installed-app catalog fetch resolving shortly
  // after mount/an audio-on toggle, appending unrelated entries). Depending
  // on the array itself caused an audible stop+restart glitch right after
  // starting audio on native builds, where AmbientAudioPlugin's
  // MediaPlayer.prepareAsync() makes that restart gap perceptible (the old
  // plain <audio> Web Audio path restarted near-instantly, so this was
  // latent but inaudible there).
  const currentWaterUrl = useMemo(
    () => allWaterSounds[waterSoundIdx]?.url ?? WATER_SOUNDS[0].url,
    [allWaterSounds, waterSoundIdx],
  );

  // Ocean sound: loop the selected recorded water track (see allWaterSounds)
  // through a lowpass + depth gain so we can still muffle & boost it based
  // on how deep the camera is. On native (Capacitor Android), this hands off
  // to AmbientAudioPlugin instead — see the audioRef type comment above and
  // src/lib/ambientAudio.ts — because Chromium's WebView pauses/ducks this
  // Web Audio graph on its own on audio-focus loss, with no way to disable
  // that from here. Falls back to the Web Audio graph on native too, for any
  // source AmbientAudio can't play (see resolveNativeAudioSource).
  useEffect(() => {
    const url = currentWaterUrl;
    const nativeSource = Capacitor.isNativePlatform() ? resolveNativeAudioSource(url) : null;

    if (!audioOn) {
      if (audioRef.current?.kind === "native") {
        AmbientAudio.stop().catch(() => {
          /* noop */
        });
        audioRef.current = null;
      } else if (audioRef.current) {
        const a = audioRef.current;
        a.master.gain.cancelScheduledValues(a.ctx.currentTime);
        a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.4);
        const dying = a;
        setTimeout(() => {
          try {
            dying.el.pause();
          } catch {
            /* noop */
          }
          try {
            dying.ctx.close();
          } catch {
            /* noop */
          }
        }, 600);
        audioRef.current = null;
      }
      return;
    }
    // This effect also re-runs when the selected water sound changes while
    // audio is already on, so tear down any existing graph immediately
    // (no fade — it's a deliberate track swap, not a mute) before rebuilding.
    if (audioRef.current?.kind === "native") {
      AmbientAudio.stop().catch(() => {
        /* noop */
      });
      audioRef.current = null;
    } else if (audioRef.current) {
      const prev = audioRef.current;
      try {
        prev.el.pause();
      } catch {
        /* noop */
      }
      try {
        prev.ctx.close();
      } catch {
        /* noop */
      }
      audioRef.current = null;
    }

    if (nativeSource) {
      AmbientAudio.play({
        source: nativeSource.source,
        isAsset: nativeSource.isAsset,
        loop: true,
        volume: audioVol,
        rate: audioSyncSpeed ? Math.max(0.2, Math.min(5, waveSpeed)) : 1,
      }).catch(() => {
        /* user gesture / device quirk — will retry on next toggle */
      });
      audioRef.current = { kind: "native" };
      return;
    }

    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();

    const el = new Audio(url);
    el.loop = true;
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    // By default the recorded water sound keeps its original speed regardless
    // of wave tempo. The user can opt-in to sync it below.
    el.playbackRate = audioSyncSpeed ? Math.max(0.2, Math.min(5, waveSpeed)) : 1;
    el.preservesPitch = true;

    const src = ctx.createMediaElementSource(el);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 18000;
    lp.Q.value = 0.6;

    const master = ctx.createGain();
    master.gain.value = 0;

    const depthGain = ctx.createGain();
    depthGain.gain.value = 1;

    src.connect(lp).connect(master).connect(depthGain).connect(ctx.destination);

    el.play().catch(() => {
      /* user gesture required — will retry on next toggle */
    });
    master.gain.setTargetAtTime(audioVol, ctx.currentTime, 0.6);

    audioRef.current = { kind: "web", ctx, el, master, depthGain, lp };
  }, [audioOn, currentWaterUrl]);

  // React to volume changes
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (a.kind === "native") {
      AmbientAudio.setVolume({ volume: audioVol }).catch(() => {
        /* noop */
      });
      return;
    }
    a.master.gain.setTargetAtTime(audioVol, a.ctx.currentTime, 0.2);
  }, [audioVol]);

  // React to tempo-sync option: only change audio speed when explicitly enabled.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const rate = audioSyncSpeed ? Math.max(0.2, Math.min(5, waveSpeed)) : 1;
    if (a.kind === "native") {
      AmbientAudio.setPlaybackRate({ rate }).catch(() => {
        /* noop */
      });
      return;
    }
    a.el.playbackRate = rate;
    a.el.preservesPitch = true;
  }, [audioSyncSpeed, waveSpeed]);

  // Screen Wake Lock: keep the display awake while the app is active.
  // The lock is automatically released when the page is hidden, so we
  // re-request it when the tab becomes visible again. The OS/browser can
  // also drop the lock on its own while the page stays visible (observed
  // on Android Chrome under thermal throttling); the sentinel's "release"
  // event fires either way, so we re-acquire there too unless it was us
  // releasing it on purpose (tab hide, toggle off, unmount).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> };
    };
    if (!nav.wakeLock) return;

    let sentinel: WakeLockSentinel | null = null;
    let active = true;
    let releasingManually = false;

    const request = async () => {
      if (!wakeLock || document.hidden) return;
      try {
        const s = await nav.wakeLock!.request("screen");
        if (!active) {
          s.release().catch(() => {
            /* noop */
          });
          return;
        }
        sentinel = s;
        s.addEventListener("release", () => {
          sentinel = null;
          if (releasingManually) {
            releasingManually = false;
            return;
          }
          if (active && wakeLock && !document.hidden) {
            request();
          }
        });
      } catch {
        // User gesture or permission may be missing — silently fail.
      }
    };

    const release = () => {
      if (sentinel) {
        releasingManually = true;
        sentinel.release().catch(() => {
          releasingManually = false;
        });
        sentinel = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        release();
      } else {
        request();
      }
    };

    request();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      release();
    };
  }, [wakeLock]);

  // Idle UI fade: hide overlays after inactivity, restore on any pointer input.
  // Paused while the settings panel is open so users can adjust without the UI vanishing.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const IDLE_MS = 3500;
    const bump = () => {
      setUiVisible(true);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      if (settingsOpen) return;
      idleTimerRef.current = window.setTimeout(() => setUiVisible(false), IDLE_MS);
    };
    bump();
    const opts: AddEventListenerOptions = { passive: true };
    window.addEventListener("pointerdown", bump, opts);
    window.addEventListener("pointermove", bump, opts);
    window.addEventListener("touchstart", bump, opts);
    window.addEventListener("keydown", bump);
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("pointermove", bump);
      window.removeEventListener("touchstart", bump);
      window.removeEventListener("keydown", bump);
    };
  }, [settingsOpen]);

  // Fullscreen state tracking.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {
        /* noop */
      });
    } else {
      document.exitFullscreen?.().catch(() => {
        /* noop */
      });
    }
  };

  // Discover every scene/environment/surface/audio track bundled across all
  // installed apps (public/apps/apps.json + each app's own manifest.json) —
  // see src/lib/appCatalog.ts for the shared discovery/path-building module
  // also used by the offline precache walker (src/lib/offlineAssets.ts).
  useEffect(() => {
    let alive = true;
    fetchAppCatalog()
      .then((catalog) => {
        if (!alive) return;
        setApps(catalog.apps);
        setCatalogScenes(catalog.scenes);
        // Drop a persisted selection that no longer exists. Imported scenes
        // are checked against IndexedDB instead (see the effect below), and
        // those of ASSETS once its list has loaded (useAssets).
        setSceneId((cur) =>
          cur &&
          !isUserSceneId(cur) &&
          !isRemoteAssetId(cur) &&
          !catalog.scenes.some((s) => s.id === cur)
            ? null
            : cur,
        );
        setCatalogEnvironments(catalog.environments);
        setSurfaces(catalog.surfaces);
        setSurfaceId((cur) => availableWaterReflection(cur, catalog.surfaces));
        setAppAudioTracks(catalog.audio);
        setAppSounds(catalog.sounds);
      })
      .catch(() => {
        if (!alive) return;
        setApps([]);
        setCatalogScenes([]);
        setCatalogEnvironments([]);
        setSurfaces([]);
        setAppAudioTracks([]);
        setAppSounds([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  // EGNA SCENER: load the imported-scene shortcuts saved on this device, and
  // drop a persisted selection of one that has since been removed.
  useEffect(() => {
    let alive = true;
    listUserScenes().then((list) => {
      if (!alive) return;
      setUserScenes(list);
      setSceneId((cur) => (isUserSceneId(cur) && !list.some((u) => u.id === cur) ? null : cur));
    });
    return () => {
      alive = false;
    };
  }, []);

  const userSceneErrorMessage = (err: unknown) => {
    const code =
      err instanceof UserSceneError
        ? err.code
        : (err as { code?: string } | null)?.code === "TOO_LARGE"
          ? "tooLarge"
          : "corrupt";
    return t(`userScenes.errors.${code}`, {
      max: Math.round(userSceneMaxBytes() / (1024 * 1024)),
    });
  };

  // IMPORTERA GLB: copies a picked .glb into this device's storage, lists it
  // as a scene and switches to it.
  const importUserSceneFile = async (file: File) => {
    setUserSceneBusy(true);
    try {
      const meta = await addUserScene(file);
      setUserScenes((list) => [...(list ?? []), meta]);
      setSceneId(meta.id);
    } catch (err) {
      console.error("Importing scene failed", err);
      window.alert(userSceneErrorMessage(err));
    } finally {
      setUserSceneBusy(false);
    }
  };
  const pickUserSceneFile = () => {
    pickFileFromDevice(".glb,model/gltf-binary", (file) => void importUserSceneFile(file), {
      binary: true,
      maxBytes: userSceneMaxBytes(),
      onError: (err) => window.alert(userSceneErrorMessage(err)),
    });
  };
  // TA BORT: forgets an imported scene (and its stored copy) on this device.
  const deleteUserScene = async (id: string) => {
    const entry = userScenes?.find((u) => u.id === id);
    if (!entry || !window.confirm(t("userScenes.removeConfirm", { name: entry.name }))) return;
    try {
      await removeUserScene(id);
      setUserScenes((list) => (list ?? []).filter((u) => u.id !== id));
      setSceneId((cur) => (cur === id ? null : cur));
    } catch (err) {
      console.error("Removing scene failed", err);
      window.alert(userSceneErrorMessage(err));
    }
  };

  // Once the installed apps are known, fetch each one's shipped "scenery"
  // presets (public/apps/<appId>/scenary/manifest.json) — read-only defaults
  // shown alongside the player's own saved ones in the ScenerySelectorDialog.
  useEffect(() => {
    let alive = true;
    if (apps.length === 0) {
      setAppSceneryPresets([]);
      return;
    }
    fetchAllAppSceneryPresets(apps.map((a) => a.id)).then((list) => {
      if (alive) setAppSceneryPresets(list);
    });
    return () => {
      alive = false;
    };
  }, [apps]);

  // Once the environment list loads, repair a persisted selection whose
  // env/era/time no longer exists (e.g. renamed or removed on disk).
  useEffect(() => {
    if (environments.length === 0 || !envId) return;
    const env = environments.find((e) => e.id === envId);
    if (!env) {
      // One of ASSETS', whose list isn't here (yet).
      if (isRemoteAssetId(envId) && !remoteAssets) return;
      setEnvId(null);
      setEnvEra(null);
      setEnvTime(null);
      return;
    }
    const era = env.eras.find((e) => e.id === envEra) ?? env.eras[0] ?? null;
    if (era?.id !== envEra) setEnvEra(era?.id ?? null);
    const time = era?.times.find((t) => t.id === envTime) ?? era?.times[0] ?? null;
    if (time?.id !== envTime) setEnvTime(time?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [environments]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * resolutionScaleRef.current);
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x032033, 1);
    // Positioned (not static) to match the CSS3D layer's own `position:
    // absolute` — both are in the same stacking context, so DOM order (the
    // CSS3D root is inserted before this canvas, see CSS3DTVManager) is what
    // decides paint order between them, enabling per-pixel occlusion via the
    // occluder-mesh technique. A static canvas would always paint above a
    // positioned sibling regardless of DOM order.
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.top = "0";
    renderer.domElement.style.left = "0";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Above water this stays at density 0 (no whiteout of distant objects);
    // it only ramps up once submerged, to sell the underwater murk on
    // default-material objects like .glb scenes and torus rings — see the
    // per-frame update below.
    scene.fog = new THREE.FogExp2(0x88aacc, 0);
    // Expose the scene graph so the scene-selector effect can add/remove models.
    sceneRef.current = scene;
    rendererRef.current = renderer;

    // The ocean/sky are custom ShaderMaterials that compute their own
    // lighting from uSunDir/uSunColor and never touch scene lights — but
    // loaded .glb scenes (Strandpark etc.) and the CSS3D TV panel's occluder
    // meshes use glTF's default MeshStandardMaterial, which renders pure
    // black with no scene lights at all. sunLight/hemiLight exist only for
    // those: driven every frame from the same time-of-day palette() the
    // shaders use (see the per-frame block below), so lit models stay
    // consistent with the sky/sun color instead of using a fixed light.
    const sunLight = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(sunLight);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x223344, 0.6);
    scene.add(hemiLight);

    const camera = new THREE.PerspectiveCamera(
      camFovRef.current,
      mount.clientWidth / mount.clientHeight,
      camNearRef.current,
      camFarRef.current,
    );

    const tvManager = new CSS3DTVManager(
      mount,
      camera,
      scene,
      mount.clientWidth,
      mount.clientHeight,
    );
    tvManager.setEditMode(editModeRef.current);
    tvManagerRef.current = tvManager;

    // KROMATISK ABERRATION post-process — only ever engaged (via
    // composer.render() instead of renderer.render()) on frames where the
    // effect is actually on, so it costs nothing when off. Built once here
    // regardless, at whatever pixel ratio the renderer already has (see
    // resolutionScale sync below for what keeps it matching afterwards).
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    // KAMERAVYER aperture: depth of field focused on the bather. Only on
    // (and only costing its extra depth render) while BLÄNDARE is set.
    const bokehPass = new BokehPass(scene, camera, { focus: 10, aperture: 0, maxblur: 0.02 });
    bokehPass.enabled = false;
    composer.addPass(bokehPass);
    const chromaticAberrationPass = new ShaderPass(CHROMATIC_ABERRATION_SHADER);
    chromaticAberrationPass.renderToScreen = true;
    composer.addPass(chromaticAberrationPass);
    // RETRO post-process, after the lens effect so its pixels stay crisp.
    // Each pass is toggled via .enabled per frame; EffectComposer routes
    // the last enabled one to the screen.
    const retroPass = new ShaderPass(RETRO_SHADER);
    composer.addPass(retroPass);
    // ANALOG TV (PAL/NTSC broadcast) last, so RETRO's pixels go "on air" too.
    const analogTvPass = new ShaderPass(ANALOG_TV_SHADER);
    composer.addPass(analogTvPass);
    let analogTvRollPos = 0;
    let analogTvLastMs = performance.now();

    // SKUGGOR: the sun's shadow map. Only the loaded scene's meshes cast/
    // receive it (see the scene-load effect); the ocean/sky/cloud shaders
    // light themselves. The shadow camera is fitted per frame in animate().
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.04;
    scene.add(sunLight.target);

    // DEKORATIONER: placed .glb decorations + their move/rotate/scale gizmo.
    const detachDecorations = deco.attach(scene, camera, renderer.domElement);

    // "Watercraft" camera mode's raft — see WatercraftRig. Built once here
    // (hidden by default; setVisible(true) only while cameraMode ===
    // "watercraft", driven each frame from the animate loop below) rather
    // than mounted per mode switch, matching torusRingField above.
    const watercraftRig = new WatercraftRig(scene, WATERCRAFT_RAFT_X, WATERCRAFT_RAFT_Z, {
      onBlockCountChange: setWatercraftBlockCount,
      onImportedStatic: () =>
        setWatercraftStatus("Imported as a static model (not a saved watercraft world)."),
    });
    watercraftRigRef.current = watercraftRig;

    // Build/sculpt input for watercraft mode: a plain tap/click anywhere on
    // the canvas (not a drag) places/removes a block or paints the sculpt
    // brush. Safe to listen unconditionally — every handler bails out via
    // the cameraModeRef check unless "watercraft" is actually the active
    // mode, and NAV/LOOK camera control here is joystick-driven rather than
    // canvas-drag-driven, so there's nothing for this to conflict with.
    const onWatercraftPointerDown = (e: PointerEvent) => {
      if (cameraModeRef.current !== "watercraft" || e.button !== 0) return;
      watercraftRig.setPointerFromEvent(renderer.domElement, e.clientX, e.clientY);
      watercraftRig.pointerDown(camera);
    };
    const onWatercraftPointerMove = (e: PointerEvent) => {
      if (cameraModeRef.current !== "watercraft") return;
      watercraftRig.setPointerFromEvent(renderer.domElement, e.clientX, e.clientY);
    };
    const onWatercraftPointerUp = () => {
      watercraftRig.pointerUp();
    };
    renderer.domElement.addEventListener("pointerdown", onWatercraftPointerDown);
    renderer.domElement.addEventListener("pointermove", onWatercraftPointerMove);
    renderer.domElement.addEventListener("pointerup", onWatercraftPointerUp);
    renderer.domElement.addEventListener("pointercancel", onWatercraftPointerUp);

    // Ocean plane (near, finely-tessellated tier — see OCEAN_BASE_SIZE above)
    const geo = new THREE.PlaneGeometry(OCEAN_BASE_SIZE, OCEAN_BASE_SIZE, 320, 320);
    geo.rotateX(-Math.PI / 2);

    // Max anisotropy for later texture loads (reflection surface, etc.).
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy?.() ?? 4;

    // 1×1 white fallback so the reflection sampler is always valid; the
    // surface-selector effect swaps in a real photo and raises uReflMix.
    const whiteTex = new THREE.DataTexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      THREE.RGBAFormat,
    );
    whiteTex.needsUpdate = true;
    reflWhiteTexRef.current = whiteTex;

    const { wave: fftWaveData, phase: fftPhaseData } = packOceanWaveComponents(fftWaveComponents);
    const { wave: dyingWaveData, phase: dyingPhaseData } =
      packOceanWaveComponents(dyingWaveComponents);
    // VÅGMATERIAL = RAYTRACED — Evan Wallace's WebGL Water techniques
    // (raytraced reflection/refraction, heightfield ripple sim, caustics,
    // soft shadows, analytic AO) layered over the waves below. See
    // src/lib/raytracedWater/RaytracedWater.ts.
    const raytracedWater = new RaytracedWater(renderer);
    const uniforms = {
      uTime: { value: 0 },
      uAmp: { value: waveAmp },
      // Realistic (JONSWAP/FFT-ocean) waveform — see uFft blend below and
      // src/lib/ocean/fftOceanSpectrum.ts for the credited source algorithm.
      // The component arrays are static for the mount's lifetime (only
      // uFft's blend weight animates), so they're set once here.
      uFft: { value: 0 },
      uFftWave: { value: fftWaveData },
      uFftPhase: { value: fftPhaseData },
      // DÖENDE VÅG (dying wave) — same idea as uFft above, but its own blend
      // weight, own time base (own TEMPO dial) and own component set from
      // generateDyingWaveComponents().
      uDying: { value: 0 },
      uDyingAmp: { value: dyingWaveAmp },
      uDyingTime: { value: 0 },
      uSwellAmp: { value: 0 },
      uSwellTime: { value: 0 },
      uDyingWave: { value: dyingWaveData },
      uDyingPhase: { value: dyingPhaseData },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSkyColor: { value: new THREE.Color(0x88aacc) },
      uHorizonColor: { value: new THREE.Color(0xffddaa) },
      uWaterDeep: { value: new THREE.Color(0x022244) },
      uWaterShallow: { value: new THREE.Color(0x2a89b8) },
      uSunColor: { value: new THREE.Color(0xffe6b0) },
      uFogColor: { value: new THREE.Color(0x88aacc) },
      uWaterColor: { value: new THREE.Vector3(1, 1, 1) },
      uOverlayColor: { value: new THREE.Vector3(1, 0, 0) },
      uOpacity: { value: 1 },
      uSurfaceTintColor: { value: new THREE.Vector3(0.165, 0.537, 0.722) },
      uSurfaceTintOpacity: { value: 0 },
      uWaterColorAlpha: { value: 0 },
      // The wave surface's background fill (the transmitted water body the
      // reflections/glints/foam "texture" sits on) — VÅGBAKGRUND / BAKGRUNDENS
      // OPACITET. uWaveBgCustom blends its color from the natural water
      // shading (0) to the flat uWaveBgCustomColor (1).
      uWaveBgCustomColor: { value: new THREE.Vector3(0.04, 0.23, 0.29) },
      uWaveBgCustom: { value: 0 },
      uWaveBgOpacity: { value: 1 },
      // Foam + detail-wave ("waves within the waves") controls — see the
      // "Detail waves" and "Foam" blocks in the ocean fragment shader.
      uFoamAmount: { value: 1 },
      uFoamCoverage: { value: 0.5 },
      uFoamScale: { value: 1 },
      uFoamColor: { value: new THREE.Vector3(0.95, 0.98, 1.0) },
      uDetailWaves: { value: 0 },
      uDetailScale: { value: 1 },
      uTintHue: { value: 0 },
      uTintSat: { value: 1 },
      uTintBright: { value: 1 },
      uSurfBright: { value: 1 },
      uSurfSat: { value: 1 },
      uUnderwater: { value: 0 },
      uRegular: { value: 0 },
      uStanding: { value: 0 },
      uSlosh: { value: 0 },
      uCross: { value: 1 },
      uPeriod: { value: 1 },
      // FREKVENS — multiplies the spatial wavenumbers of every waveform
      // (analytic, FFT and vortex alike); see waveHeight() in the JS above,
      // which this shader is kept in sync with.
      uFreq: { value: effectiveWaveFreq(waveFreq, waveTravel) },
      uPeak: { value: 1 },
      // VÅGKURVA (apps/wave-shape): the drawn wave shape, 128 samples of
      // one period packed 4 per vec4, and how much of it replaces SPETS's
      // shape (eased 0..1). See shp() below and surfaceWave() in the JS.
      uShapeLut: {
        value: Array.from({ length: WAVE_SHAPE_LUT_SIZE / 4 }, () => new THREE.Vector4()),
      },
      uShapeMix: { value: 0 },
      uQuality: { value: 0 },
      uDir: { value: 0 },
      uVortex: { value: 0 },
      uVortexOpening: { value: 14 },
      uVortexCenter: { value: new THREE.Vector2(0, 0) },
      // +1 = the whirlpool's water circulates "cw" (same sense as the camera's
      // cw orbit), -1 = "ccw".
      uVortexSpin: { value: 1 },
      // Whirlpool center depth (m) for both funnels below; 0 = AUTO (1.6 x
      // the throat). See whirlpoolCenterDepth() in the JS above.
      uVortexDepth: { value: 0 },
      // STRÖMMAR: a scene's own whirlpool, local to its centre: x/y = centre
      // (x, z), z = throat opening, w = blend (0 = none).
      uSceneWhirlpool: { value: new THREE.Vector4(0, 0, 14, 0) },
      // Selectable photo reflection: sampled along the reflection vector.
      uReflTex: { value: whiteTex },
      uReflMix: { value: 0 },
      // Procedural sphere-map ("matcap") material: a stylized, glossy
      // sphere-lit look driven by the view-space normal rather than a real
      // reflection — cheap, and unlike the photo reflection above it stays
      // convincing at any camera angle. uSphereMix is the blend amount.
      uSphereMix: { value: 0 },
      // MOLNYTA: 0 = water, 1 = the surface shaded as clouds.
      uCloudSurface: { value: 0 },
      // Trochoidal (Gerstner-like) horizontal displacement blended in on top
      // of the existing sine/shaped height — purely a vertex-shader visual,
      // never fed into the JS-side waveHeight() the camera physics reads.
      uTrochoid: { value: 0 },
      // HEAVE SKEW: a temporal phase warp shared with the JS-side
      // waveHeight() the camera physics reads (see warpPhase() there) — so
      // the rendered surface's own rise/sink timing actually matches what's
      // lifting the camera, unlike uTrochoid above.
      uSkew: { value: 0 },
      // Grumlighet (turbidity), shared with the seafloor/mid-cloud/sky
      // shaders — see uTurbidity handling in the fragment shader below.
      uTurbidity: { value: 0 },
      // ÄKTA KAUSTIK: real Snell's-law refraction of the view ray reveals
      // the actual seafloor tint in shallow water instead of the fixed
      // deep/shallow gradient — see uRefraction handling below. Shares the
      // floor's live color/depth so the two stay consistent.
      uRefraction: { value: 0 },
      uFloorColor: { value: new THREE.Color(0xd8c078) },
      uFloorDepth: { value: 14 },
      // BÄTTRE LJUS: the environment skybox reflected along the wave normal
      // (uEnvReflMix 0 = off), rotated like the backdrop and tinted by
      // DYGNSTONING so the reflection matches what's on screen.
      uEnvTex: { value: whiteTex as THREE.Texture },
      uEnvReflMix: { value: 0 },
      uEnvRotY: { value: 0 },
      uEnvTint: { value: new THREE.Color(1, 1, 1) },
      // DYGNSBYTE: the era's night skybox, cross-faded in by uEnvNightMix.
      uEnvTexNight: { value: whiteTex as THREE.Texture },
      uEnvNightMix: { value: 0 },
      uEnvRotYNight: { value: 0 },
      uEnvTintNight: { value: new THREE.Color(1, 1, 1) },
      // SOLTONING: sunrise/sunset glow on the reflected skybox (0 = off).
      uEnvSunTint: { value: 0 },
      // HIMMELSLJUS: SOLTONING's color (brightest channel 1) and how much of
      // the sky it covers (0 = toward the sun/horizon, 1 = everywhere).
      uEnvSunTintColor: { value: new THREE.Color(1, 0.6, 0.4) },
      uEnvSunTintSpread: { value: 0 },
      // NORRSKEN: the aurora's glow reflected in the water — its color ×
      // brightness (0 = off), the elevation (radians) of the main band and
      // HÖJD (0 = low in the north .. 1 = overhead, all around).
      uAuroraGlow: { value: new THREE.Color(0, 0, 0) },
      uAuroraElev: { value: 0.3 },
      uAuroraHeight: { value: 0.35 },
      // VATTENGLÖD: emissive glow added to the water body.
      uGlow: { value: 0 },
      uGlowColor: { value: new THREE.Vector3(0.22, 0.84, 1) },
      // FYRVERKERILJUS: the latest bursts' colored flashes (xyz position;
      // color·intensity in candela), copied from Fireworks every frame.
      uFwLightPos: {
        value: Array.from({ length: FIREWORKS_LIGHTS }, () => new THREE.Vector4(0, -1e6, 0, 0)),
      },
      uFwLightCol: {
        value: Array.from({ length: FIREWORKS_LIGHTS }, () => new THREE.Vector3()),
      },
      ...raytracedWater.uniforms,
    };
    // Expose the uniforms so the surface-selector effect can feed in a photo.
    waterUniformsRef.current = uniforms as unknown as Record<string, { value: unknown }>;

    // The ocean's wave displacement, shared by the mesh below and by the
    // RAYTRACED material's caustics pass (so caustics focus through exactly
    // the waves on screen, whichever waveform is active).
    const waveGlsl = /* glsl */ `
      uniform float uTime;
      uniform float uAmp;
      uniform float uRegular;
      // VÅGFORM = STÅENDE: blends the regular waveform from travelling
      // crests to a standing wave (see the standing branch of waveHeight()).
      uniform float uStanding;
      // VÅGFORM = SKVALPANDE: blends the regular waveform from travelling
      // crests to a train that sloshes back and forth while the mean level
      // rises and falls (see sloshShift()/sloshLevel() in the JS).
      uniform float uSlosh;
      uniform float uCross;
      uniform float uPeriod;
      uniform float uFreq;
      uniform float uPeak;
      uniform vec4 uShapeLut[${WAVE_SHAPE_LUT_SIZE / 4}];
      uniform float uShapeMix;
      uniform float uTrochoid;
      uniform float uSkew;
      uniform float uDir;
      uniform float uVortex;
      uniform float uVortexOpening;
      uniform vec2 uVortexCenter;
      uniform float uVortexSpin;
      uniform float uVortexDepth;
      float vortexDepth(float op) {
        return uVortexDepth > 0.0 ? uVortexDepth : op * 1.6;
      }
      uniform vec4 uSceneWhirlpool;
      // Realistic (JONSWAP/FFT-ocean) waveform, ported from
      // https://github.com/drsounds/OceanDemo (MIT, Popov / evpopov.com) —
      // see src/lib/ocean/fftOceanSpectrum.ts for the full derivation. Each
      // component is one cosine term of a spectrum-sampled sum-of-sinusoids
      // realization: vec4(kx, kz, amplitude, omega) + a parallel phase.
      uniform float uFft;
      uniform vec4 uFftWave[${FFT_WAVE_COUNT}];
      uniform float uFftPhase[${FFT_WAVE_COUNT}];
      // DÖENDE VÅG (dying wave) — a long, decaying-swell overlay blended in
      // on top of whichever base waveform (uRegular/uFft) is active, with its
      // own time base (uDyingTime, driven by the DÖD VÅG TEMPO dial) and own
      // height (uDyingAmp, DÖD VÅG HÖJD) so it can run independently of the
      // other wave layers. See generateDyingWaveComponents() in
      // src/lib/ocean/fftOceanSpectrum.ts.
      uniform float uDying;
      uniform float uDyingAmp;
      uniform float uDyingTime;
      uniform float uSwellAmp;
      uniform float uSwellTime;
      uniform vec4 uDyingWave[${DYING_WAVE_COUNT}];
      uniform float uDyingPhase[${DYING_WAVE_COUNT}];
      // RAYTRACED material blend — gates the extra trough-AO samples below.
      uniform float uRtMix;

      // FREKVENS scales each component's wave vector, which can push it past
      // the mesh's Nyquist limit into aliasing noise — fade those out. Mirror
      // of kAliasFade() in src/lib/ocean/fftOceanSpectrum.ts (same edges, so
      // the camera physics and the rendered surface agree); a no-op at
      // uFreq = 1, where no generated component reaches the fade's start.
      float kAliasFade(vec2 k) {
        return 1.0 - smoothstep(${K_ALIAS_FADE_GLSL.start}, ${K_ALIAS_FADE_GLSL.end}, length(k));
      }

      float fftHeight(vec2 xz, float t) {
        float h = 0.0;
        for (int i = 0; i < ${FFT_WAVE_COUNT}; i++) {
          vec4 w = uFftWave[i];
          vec2 k = w.xy * uFreq;
          h += w.z * kAliasFade(k) * cos(k.x * xz.x + k.y * xz.y - w.w * t + uFftPhase[i]);
        }
        return h;
      }

      // Same idea as fftHeight() above, sampling the long-swell-only
      // DÖENDE VÅG component set instead — see generateDyingWaveComponents().
      float dyingHeight(vec2 xz, float t) {
        float h = 0.0;
        for (int i = 0; i < ${DYING_WAVE_COUNT}; i++) {
          vec4 w = uDyingWave[i];
          vec2 k = w.xy * uFreq;
          h += w.z * kAliasFade(k) * cos(k.x * xz.x + k.y * xz.y - w.w * t + uDyingPhase[i]);
        }
        return h;
      }

      // HEAVE SKEW — see warpPhase() in the JS above, kept in sync: warps
      // only a temporal phase (never a term that also carries x/z), applied
      // at each wave()/waveHeight() call site *before* combining with that
      // term's spatial phase, so any fixed-time snapshot of the mesh stays
      // an undistorted sine — no new phase-bunched faces.
      float warpPhase(float phase, float skew) {
        return phase + clamp(skew, 0.0, 0.9) * sin(phase);
      }

      // Rounded Gaussian crest boost — sharpens the wave top without creating
      // near-vertical phase-bunched faces that alias when viewed from the side.
      float shpBase(float theta) {
        float k = clamp((uPeak - 1.0) / 5.0, 0.0, 1.0);
        // Gaussian crest-pulse strength cut hard (was 0.28) — see
        // shapedWave() in the JS above for the numeric reasoning, kept in
        // sync.
        float amount = max(0.0, uPeak - 1.0) * 0.08;
        float wrapped = atan(sin(theta - 1.57079632679), cos(theta - 1.57079632679));
        float width = mix(0.72, 0.6, k);
        float crest = exp(-(wrapped * wrapped) / (2.0 * width * width));
        // Analytic mean of the Gaussian pulse over one period, so raising
        // SPETS keeps the mean surface level and only sharpens the top.
        float mean = width * 0.3989;
        // Extra pow-based crest boost purely on the positive lobe — adds a
        // realistic near-cusp peak without steepening the wave face.
        float base = sin(theta);
        float peakBoost = pow(max(base, 0.0), mix(1.0, 1.8, k)) - 0.3183 * mix(0.0, 1.0, k);
        // Smooth (Stokes-like) second-harmonic term — see shapedWave() in
        // the JS above, kept in sync. No kinks, safe at any SPETS value.
        float stokes = -cos(2.0 * theta) * k * 0.01;
        return (base + stokes + amount * (crest - mean) + k * 0.55 * peakBoost) / (1.0 + amount * 0.28 + k * 0.35 + k * 0.01);
      }

      // VÅGKURVA lookup: sample i of the drawn period (see uShapeLut).
      float shapeLutAt(int i) {
        vec4 v = uShapeLut[i / 4];
        int c = i - (i / 4) * 4;
        return c == 0 ? v.x : (c == 1 ? v.y : (c == 2 ? v.z : v.w));
      }
      // The regular/spread wave shape: SPETS's shaped sine, or the drawn
      // VÅGKURVA curve blended in by uShapeMix. Linear between samples,
      // exactly like sampleWaveShapeLut() in apps/wave-shape/waveCurve.ts,
      // which the JS buoyancy uses, so the camera floats on this surface.
      float shp(float theta) {
        float b = shpBase(theta);
        if (uShapeMix <= 0.0) return b;
        float n = ${WAVE_SHAPE_LUT_SIZE}.0;
        float f = theta / 6.28318530718 * n;
        f -= floor(f / n) * n;
        float fi = floor(f);
        int i0 = int(fi);
        if (i0 >= ${WAVE_SHAPE_LUT_SIZE}) i0 = 0;
        int i1 = i0 + 1 >= ${WAVE_SHAPE_LUT_SIZE} ? 0 : i0 + 1;
        float cv = mix(shapeLutAt(i0), shapeLutAt(i1), f - fi);
        return mix(b, cv, uShapeMix);
      }


      float wave(vec3 pIn, float t, float amp, float rippleFade, float dyingAmp, float swellAmp) {
        // Rotate horizontal coords by uDir so wave crests advance in the
        // chosen direction. Small ripples stay in world space so they still
        // sparkle from every angle. Uses compass-bearing convention (0 =
        // world +z, 90deg = world +x), matching the JS waveHeight() and the
        // angle dial, rather than the math-angle convention. Negated to
        // match waveHeight(): every phase term below is p.x/p.z*k + t*speed,
        // and that sign makes crests travel toward -p, not +p — the
        // negation here points +p (and so crest travel) at uDir directly.
        float cd = -sin(uDir), sd = -cos(uDir);
        vec3 p = vec3(cd * pIn.x + sd * pIn.z, pIn.y, -sd * pIn.x + cd * pIn.z);
        // Regular sine along x, with optional cross-axis sine so it doesn't
        // look like a flat carpet when uRegular = 1. uPeriod scales the
        // spatial wavelength (higher = longer, calmer swells); uFreq (FREKVENS)
        // scales it the other way, and unlike uPeriod also reaches the swell
        // and FFT terms below.
        float regX = shp(p.x * (0.12 * uFreq / uPeriod) + warpPhase(t * 0.9, uSkew)) * 2.6 * amp;
        // Cross wave shares the main wave's rate (see waveHeight()) so heave
        // stays an even rise-and-sink instead of beating.
        float regZ = shp(p.z * (0.09 * uFreq / uPeriod) + 1.1 + warpPhase(t * 0.9, uSkew)) * 1.4 * amp * uCross;
        float reg = regX + regZ;
        if (uStanding > 0.001) {
          // Standing wave: fixed spatial pattern whose sign oscillates, so
          // alternate crests rise while their neighbours sink. Same
          // wavenumbers, speeds and amplitudes as the travelling form above.
          float stX = shp(p.x * (0.12 * uFreq / uPeriod)) * sin(warpPhase(t * 0.9, uSkew)) * 2.6 * amp;
          float stZ = shp(p.z * (0.09 * uFreq / uPeriod)) * sin(warpPhase(t * 0.9, uSkew)) * 1.4 * amp * uCross;
          reg = mix(reg, stX + stZ, uStanding);
        }
        if (uSlosh > 0.001) {
          // Surging wave: same rolling crests, but displaced back and forth
          // by one slow shared phase instead of travelling, plus a mean-level
          // rise (fast) and fall (slow). Constants match SLOSH_* in the JS.
          float sPh = warpPhase(t * 0.45, uSkew);
          float sw = 2.4 * sin(sPh);
          float suX = shp(p.x * (0.12 * uFreq / uPeriod) + sw) * 2.6 * amp;
          float suZ = shp(p.z * (0.09 * uFreq / uPeriod) + 1.1 + sw) * 1.4 * amp * uCross;
          float suL = sin(warpPhase(sPh + 0.35, 0.8)) * 1.8 * amp;
          reg = mix(reg, suX + suZ + suL, uSlosh);
        }

        // Large primary swell (chaotic sum of sines)
        float w1 = shp(p.x * 0.12 * uFreq + warpPhase(t * 0.9, uSkew)) * 1.0;
        float w2 = shp(p.z * 0.17 * uFreq + warpPhase(t * 0.7 + 1.3, uSkew)) * 0.75;
        float w3 = shp((p.x * 0.22 + p.z * 0.19) * uFreq + warpPhase(t * 1.4 + 2.1, uSkew)) * 0.5;
        float w4 = shp((p.x * 0.31 - p.z * 0.11) * uFreq + warpPhase(t * 1.8 + 0.4, uSkew)) * 0.35;
        float big = (w1 + w2 + w3 + w4) * amp;

        // Small ripples on top of the swell — high frequency, so they must
        // fade with distance well before the mesh becomes under-sampled or
        // they alias into jagged spikes at grazing angles. Deliberately left
        // out of uFreq: these are decorative surface sparkle rather than part
        // of the wave train, and they already sit near the mesh's resolution
        // limit, so scaling them up would alias straight into the boiling
        // look the distance fade above exists to prevent.
        float r1 = sin(p.x * 0.85 + p.z * 0.42 + t * 2.6) * 0.06;
        float r2 = sin(p.x * 0.55 - p.z * 0.95 + t * 3.1 + 1.7) * 0.05;
        float r3 = sin((p.x * 1.35 + p.z * 1.15) + t * 3.8 + 0.6) * 0.035;
        float r4 = sin((p.x * 1.9 - p.z * 1.6) + t * 4.7 + 2.3) * 0.022;
        float ripples = (r1 + r2 + r3 + r4) * (1.0 - uRegular) * rippleFade;

        float base = mix(big + ripples, reg, uRegular);
        if (uFft > 0.001) {
          float fft = fftHeight(p.xz, t) * amp;
          base = mix(base, fft, uFft);
        }
        if (uDying > 0.001) {
          float dying = dyingHeight(p.xz, uDyingTime) * dyingAmp;
          base = mix(base, dying, uDying);
        }
        if (swellAmp > 0.001) {
          base += dyingHeight(p.xz, uSwellTime) * swellAmp;
        }
        return base;
      }

      // Displacement of the still-water point wpBaseIn (world space; the
      // ocean mesh is only ever translated, so this is also the local offset),
      // its surface normal n, and — for the RAYTRACED material's analytic
      // trough occlusion — the height field's Laplacian lap.
      vec3 oceanOffset(vec3 wpBaseIn, out vec3 n, out float lap) {
        vec3 p = vec3(0.0);
        vec4 wpBase = vec4(wpBaseIn, 1.0);

        // Distance-based amplitude falloff — far triangles get very thin at
        // grazing angles and alias into jagged spikes on the horizon. Fade
        // waves smoothly to flat well before they hit the plane edge.
        float distXZ = length(wpBase.xz - cameraPosition.xz);
        // In vortex mode the camera orbits near the throat, so far water is
        // in view around the funnel. Push the fade out much further so the
        // surrounding sea stays alive instead of looking like a lone tornado
        // on a mirror-flat plane.
        float fadeNear = mix(40.0, 180.0, uVortex);
        float fadeFar  = mix(180.0, 500.0, uVortex);
        float ampFade = 1.0 - smoothstep(fadeNear, fadeFar, distXZ);
        float rippleNear = mix(18.0, 60.0, uVortex);
        float rippleFar  = mix(70.0, 220.0, uVortex);
        float rippleFade = 1.0 - smoothstep(rippleNear, rippleFar, distXZ);
        float ampF = uAmp * ampFade;
        float dyingAmpF = uDyingAmp * ampFade;
        float swellAmpF = uSwellAmp * ampFade;

        float h = wave(wpBase.xyz, uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
        p.y += h;


        // approximate normal via finite differences — small epsilon so
        // the ripples contribute crisp shading.
        float e = 0.22;
        float hx = wave(wpBase.xyz + vec3(e, 0.0, 0.0), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
        float hz = wave(wpBase.xyz + vec3(0.0, 0.0, e), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
        n = normalize(vec3(h - hx, e, h - hz));

        // RAYTRACED analytic AO: wave troughs (positive curvature) see less
        // sky. A wider stencil than the normal's so it follows the swell
        // rather than the ripples.
        lap = 0.0;
        if (uRtMix > 0.001) {
          float E = 1.5;
          float hpx = wave(wpBase.xyz + vec3(E, 0.0, 0.0), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
          float hmx = wave(wpBase.xyz - vec3(E, 0.0, 0.0), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
          float hpz = wave(wpBase.xyz + vec3(0.0, 0.0, E), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
          float hmz = wave(wpBase.xyz - vec3(0.0, 0.0, E), uTime, ampF, rippleFade, dyingAmpF, swellAmpF);
          lap = (hpx + hmx + hpz + hmz - 4.0 * h) / (E * E);
        }

        // Trochoidal (Gerstner-like) horizontal displacement: shifts each
        // vertex sideways along the local wave slope, which bunches vertices
        // together on the rising face and spreads them apart in the trough —
        // the classic sharp-crest, wide-trough trochoid silhouette a pure
        // sine height field can't produce. This only ever moves the mesh
        // (visual); the JS-side waveHeight() the camera buoyancy reads is a
        // separate function untouched by uTrochoid, so it never feeds back
        // into camera movement.
        if (uTrochoid > 0.001) {
          float dhdx = (h - hx) / e;
          float dhdz = (h - hz) / e;
          // Off inside the whirlpool: shoving vertices along the swell's
          // slope on top of the funnel folds its walls into tentacles.
          float steepness = min(ampF, 3.0) * 0.7 * uTrochoid * (1.0 - uVortex);
          p.x += dhdx * steepness;
          p.z += dhdz * steepness;
        }

        // Vortex funnel: sink the mesh toward the center with a Gaussian well.
        // Depth of the pit scales with the opening so the walls stay steep but
        // proportional. Inside the vortex we swap the directional swell for a
        // spiral wave whose crests wrap around the funnel and circulate around
        // the center (drifting inward), instead of rings radiating out of it.
        // See whirlpoolSurfaceHeight() in the JS above for the same formula.
        if (uVortex > 0.001) {
          vec2 rvec = wpBase.xz - uVortexCenter;
          float r = length(rvec);
          float op = max(1.0, uVortexOpening);
          float g = exp(-(r*r) / (op*op));
          float pit = -vortexDepth(op) * g;
          float kR = 0.12 * uFreq / uPeriod;
          // Integer arm count keeps the spiral seamless across atan's branch
          // cut; few arms keep the crests nearly tangential (wrapping around
          // the center) rather than radial spokes.
          float arms = max(1.0, floor(kR * op * 0.6 + 0.5));
          float theta = atan(rvec.y, rvec.x);
          float phase = r * kR + uTime * 0.9 - uVortexSpin * arms * (theta - uVortexSpin * 0.35 * uTime);
          // Vortex waves must be an even sine wave: ignore SPETS/chaos/cross-wave
          // shaping here so the orbit never produces uneven jumps. Capped
          // against the throat size so high waves can't outgrow the funnel,
          // and faded to zero at the center so the arms never pinch into a star.
          float a0 = min(2.6 * ampF, op * 0.35);
          float A = a0 * (1.0 - g);
          float hR = sin(phase) * A;
          float pyRad = pit + hR;
          p.y = mix(p.y, pyRad, uVortex);
          // Analytic normal: gradient of pyRad split into radial and
          // tangential (around-the-center) parts.
          float dg = -2.0 * g / (op * op);
          vec2 rn = r > 0.0001 ? rvec / r : vec2(0.0);
          vec2 tn = vec2(-rn.y, rn.x);
          float dA = -a0 * dg * r;
          float slopeR = -vortexDepth(op) * dg * r + dA * sin(phase) + A * cos(phase) * kR;
          float slopeT = r > 0.0001 ? A * cos(phase) * (-uVortexSpin * arms) / r : 0.0;
          vec2 grad = rn * slopeR + tn * slopeT;
          vec3 nv = normalize(vec3(-grad.x, 1.0, -grad.y));
          n = normalize(mix(n, nv, uVortex));
        }

        // STRÖMMAR: a scene whirlpool, drawn in every camera mode. Same funnel
        // as above, but only near its own centre (the mask fades it out), so
        // the rest of the sea keeps its normal waves.
        if (uSceneWhirlpool.w > 0.001) {
          vec2 rvec = wpBase.xz - uSceneWhirlpool.xy;
          float r = length(rvec);
          float op = max(1.0, uSceneWhirlpool.z);
          float mask = uSceneWhirlpool.w * (1.0 - smoothstep(op * 2.5, op * 5.0, r));
          if (mask > 0.001) {
            float g = exp(-(r*r) / (op*op));
            float pit = -vortexDepth(op) * g;
            float kR = 0.12 * uFreq / uPeriod;
            float arms = max(1.0, floor(kR * op * 0.6 + 0.5));
            float theta = atan(rvec.y, rvec.x);
            float phase = r * kR + uTime * 0.9 - uVortexSpin * arms * (theta - uVortexSpin * 0.35 * uTime);
            float a0 = min(2.6 * ampF, op * 0.35);
            float A = a0 * (1.0 - g);
            float pyRad = pit + sin(phase) * A;
            p.y = mix(p.y, pyRad, mask);
            float dg = -2.0 * g / (op * op);
            vec2 rn = r > 0.0001 ? rvec / r : vec2(0.0);
            vec2 tn = vec2(-rn.y, rn.x);
            float dA = -a0 * dg * r;
            float slopeR = -vortexDepth(op) * dg * r + dA * sin(phase) + A * cos(phase) * kR;
            float slopeT = r > 0.0001 ? A * cos(phase) * (-uVortexSpin * arms) / r : 0.0;
            vec2 grad = rn * slopeR + tn * slopeT;
            vec3 nv = normalize(vec3(-grad.x, 1.0, -grad.y));
            n = normalize(mix(n, nv, mask));
          }
        }

        return p;
      }
    `;

    const vertexShader = /* glsl */ `
      ${waveGlsl}
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vRtAo;

      void main() {
        vec4 wpBase = modelMatrix * vec4(position, 1.0);
        vec3 n;
        float lap;
        vec3 p = position + oceanOffset(wpBase.xyz, n, lap);
        vRtAo = 1.0 / (1.0 + max(lap, 0.0) * 6.0);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormal = n;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;

    const fragmentShader = /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uSunColor;
      uniform vec3 uWaterColor;
      // The water color picker's own flat overlay color (see the "Water
      // color overlay" block below) — independent of uWaterColor, which is
      // the always-on WATER preset tint multiplier.
      uniform vec3 uOverlayColor;
      uniform float uOpacity;
      uniform vec3 uSurfaceTintColor;
      uniform float uSurfaceTintOpacity;
      // Independent alpha for the flat overlay color blended in below (see
      // the "Water color overlay" block) — separate from uOpacity
      // (translucency to whatever's behind the water).
      uniform float uWaterColorAlpha;
      // Wave background fill: optional custom color (uWaveBgCustom 0..1
      // blends it in) and the fill's own opacity, independent of the
      // reflection/glint/foam texture on top (see "Wave background" below).
      uniform vec3 uWaveBgCustomColor;
      uniform float uWaveBgCustom;
      uniform float uWaveBgOpacity;
      // Foam look (SKUM dials): overall strength, how much of the surface
      // it covers, pattern size in meters, and its color.
      uniform float uFoamAmount;
      uniform float uFoamCoverage;
      uniform float uFoamScale;
      uniform vec3 uFoamColor;
      // Detail waves (DETALJVÅGOR): strength + wavelength multiplier of the
      // short wind waves riding on top of the swell. uDir is the same wave
      // direction the vertex shader uses, so they travel with the swell.
      uniform float uDetailWaves;
      uniform float uDetailScale;
      uniform float uDir;
      uniform float uTintHue;
      uniform float uTintSat;
      uniform float uTintBright;
      uniform float uSurfBright;
      uniform float uSurfSat;
      uniform float uUnderwater;
      uniform float uTime;
      uniform float uAmp;
      uniform float uQuality;
      uniform sampler2D uReflTex;
      uniform float uReflMix;
      uniform sampler2D uEnvTex;
      uniform float uEnvReflMix;
      uniform float uEnvRotY;
      uniform vec3 uEnvTint;
      uniform sampler2D uEnvTexNight;
      uniform float uEnvNightMix;
      uniform float uEnvRotYNight;
      uniform vec3 uEnvTintNight;
      uniform float uEnvSunTint;
      uniform vec3 uEnvSunTintColor;
      uniform float uEnvSunTintSpread;
      uniform vec3 uAuroraGlow;
      uniform float uAuroraElev;
      uniform float uAuroraHeight;
      uniform float uGlow;
      uniform vec3 uGlowColor;
      uniform vec4 uFwLightPos[${FIREWORKS_LIGHTS}];
      uniform vec3 uFwLightCol[${FIREWORKS_LIGHTS}];
      uniform float uSphereMix;
      uniform float uCloudSurface;
      uniform float uTurbidity;
      uniform float uRefraction;
      uniform vec3 uFloorColor;
      uniform float uFloorDepth;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vRtAo;
      ${RT_SIM_GLSL}
      ${RT_FLOOR_GLSL}
      ${RT_WATER_GLSL}

      // Hue rotation in RGB space (angle in radians).
      mat3 hueRotate(float angle) {
        float c = cos(angle), s = sin(angle);
        float oneThird = 1.0 / 3.0;
        float root3inv = 0.57735026919;
        return mat3(
          c + oneThird * (1.0 - c),         -root3inv * s + oneThird * (1.0 - c),  root3inv * s + oneThird * (1.0 - c),
          root3inv * s + oneThird * (1.0 - c), c + oneThird * (1.0 - c),          -root3inv * s + oneThird * (1.0 - c),
          -root3inv * s + oneThird * (1.0 - c), root3inv * s + oneThird * (1.0 - c), c + oneThird * (1.0 - c)
        );
      }

      // Value noise + fbm reused from the seafloor shader, for the optional
      // high-quality micro-chop and foam below. Kept to 3 octaves (vs the
      // floor's 5) since this runs per-pixel over the whole ocean plane.
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
      float vnoise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0,0.0));
        float c = hash(i + vec2(0.0,1.0));
        float d = hash(i + vec2(1.0,1.0));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(a,b,u.x) + (c-a)*u.y*(1.0-u.x) + (d-b)*u.x*u.y;
      }
      float fbm(vec2 p){
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p *= 2.02; a *= 0.5;
        }
        return v;
      }

      // Cellular (Voronoi) edge distance — ~0 along the borders between
      // cells, which is what gives foam its lacy, bubble-cluster look instead
      // of the soft blobs plain fbm produces.
      vec2 hash2(vec2 p){
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }
      float voronoiEdge(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        float d1 = 8.0; float d2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 r = g + hash2(i + g) - f;
            float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
          }
        }
        return sqrt(d2) - sqrt(d1);
      }

      // Detail waves — "waves within the waves": a small directional
      // spectrum of short wind waves (≈0.5–3.5m at DETALJVÅGSTORLEK 1)
      // spread ±45° around the swell direction, each moving at its own
      // deep-water phase speed (w = sqrt(g·k)), so they visibly crawl over
      // the big swell instead of being welded to it. Returns the heightfield
      // gradient (for normal perturbation); crest is a normalized 0–1 peak
      // indicator used to seed whitecaps. Each component fades out once it
      // gets too fine for the pixel footprint at that distance (same
      // anti-"boiling" reasoning as shim below).
      vec2 detailWaveGrad(vec2 p, float t, float scale, float dist, out float crest) {
        vec2 base = vec2(-sin(uDir), -cos(uDir));
        vec2 grad = vec2(0.0);
        float c = 0.0; float cw = 0.0;
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float ang = (hash(vec2(fi, 3.7)) - 0.5) * 1.6;
          float ca = cos(ang); float sa = sin(ang);
          vec2 d = vec2(base.x * ca - base.y * sa, base.x * sa + base.y * ca);
          float wl = mix(0.5, 3.5, fi / 7.0) * scale;
          float k = 6.2831853 / wl;
          float w = sqrt(9.81 * k);
          float a = wl * 0.018;
          float fade = 1.0 - smoothstep(wl * 6.0, wl * 22.0, dist);
          float ph = k * dot(d, p) - w * t + hash(vec2(fi, 9.1)) * 6.2831853;
          grad += d * (a * k * cos(ph) * fade);
          c += a * fade * pow(0.5 + 0.5 * sin(ph), 4.0);
          cw += a;
        }
        crest = c / max(cw, 1e-4);
        return grad;
      }

      // Procedural sphere-map ("matcap") material: instead of sampling a
      // real environment, a glossy sphere-lit look is derived analytically
      // from the surface's VIEW-SPACE normal (the classic matcap trick) —
      // an off-center highlight blob plus a rim brighten, always coherent
      // from any camera angle and needing no extra texture asset.
      vec3 sphereMapShade(vec3 Nsh, vec3 baseCol) {
        vec3 viewN = normalize((viewMatrix * vec4(Nsh, 0.0)).xyz);
        vec2 muv = viewN.xy * 0.5 + 0.5;
        float hiCore = smoothstep(0.16, 0.0, length(muv - vec2(0.32, 0.68)));
        float hiSoft = smoothstep(0.55, 0.0, length(muv - vec2(0.32, 0.68)));
        float rim = pow(clamp(1.0 - viewN.z, 0.0, 1.0), 3.0);
        vec3 body = mix(baseCol * 0.32, baseCol * 0.95, hiSoft);
        return body + vec3(1.0) * hiCore * 0.95 + vec3(rim * 0.15);
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Apply user color adjustments on top of the water-color preset.
        vec3 tint = uWaterColor * uTintBright;
        tint = hueRotate(uTintHue) * tint;
        vec3 gray = vec3(dot(tint, vec3(0.299, 0.587, 0.114)));
        tint = mix(gray, tint, uTintSat);

        float NdotV = clamp(dot(N, V), 0.0, 1.0);

        // Schlick Fresnel with water's real F0 (~0.02) — grazing angles push
        // reflectance to 1.0 for natural rim shimmer, straight-down stays dim.
        float F0 = 0.02;
        float fres = F0 + (1.0 - F0) * pow(1.0 - NdotV, 5.0);

        // Distance from camera in the water plane — same idea as the vertex
        // shader's ampFade/rippleFade (see uTrochoid's neighborhood above),
        // but computed here since the fine per-pixel normal perturbations
        // below have no vertex-side equivalent to inherit a fade from. Every
        // wave mode (REGELBUNDEN/FFT-HAV/DÖENDE VÅG) shares this same
        // fragment shader, so an un-faded high-frequency term here reads as
        // "boiling water" regardless of which waveform is actually driving
        // the mesh underneath it.
        float shimDist = length(vWorldPos.xz - cameraPosition.xz);

        // Micro-shimmer: high-frequency normal perturbation for scale-fine
        // sparkle that only shows up near the Fresnel rim / sun highlight.
        // At ~4-6 rad/m (≈1-1.7m wavelength) this is far finer than anything
        // else in the shader and had no distance fade at all, so once enough
        // of the visible water sits at a grazing angle — where each pixel's
        // footprint spans many wavelengths of it — it aliased into a dense,
        // shimmering "boiling" texture instead of the intended sparse sparkle.
        // Distance alone isn't enough to tame it though: reflect(-V, Nshim)
        // is inherently hypersensitive to normal perturbation right as NdotV
        // approaches 0 (a grazing ray's reflection direction swings hugely
        // for a tiny normal wobble), so even a mostly-distance-faded shim
        // still visibly shimmers at the most extreme grazing angles — fade
        // it out there too, accepting a little less rim sparkle for a lot
        // less boiling.
        float shimFade = (1.0 - smoothstep(10.0, 40.0, shimDist)) * smoothstep(0.02, 0.15, NdotV);
        float shim = sin(vWorldPos.x * 3.7 + vWorldPos.z * 4.3) *
                     sin(vWorldPos.x * 5.1 - vWorldPos.z * 6.2) * shimFade;
        vec3 Nshim = normalize(N + vec3(shim * 0.06, 0.0, shim * 0.05));

        // Fine procedural micro-chop (HIGH quality only) — breaks up the
        // too-clean analytic-sine "plasma" look with organic, non-repeating
        // detail. uQuality is a uniform (same value for every fragment in
        // the draw call), so this branch is free when off. Foam used to live
        // in here too; it now has its own SKUM-gated block below.
        float foam = 0.0;
        if (uQuality > 0.5) {
          // Coarser frequency than shim above, so it stays resolved (and
          // fades out) at a proportionally longer distance; same grazing-
          // angle taming since it feeds the same reflection-sensitive Nshim.
          float microFade = (1.0 - smoothstep(20.0, 90.0, shimDist)) * smoothstep(0.02, 0.15, NdotV);
          float n1 = fbm(vWorldPos.xz * 0.6 + vec2(uTime * 0.05, uTime * 0.03));
          float n2 = fbm(vWorldPos.xz * 2.3 - vec2(uTime * 0.08, uTime * 0.11));
          float microBump = ((n1 - 0.5) * 0.05 + (n2 - 0.5) * 0.025) * microFade;
          Nshim = normalize(Nshim + vec3(microBump, 0.0, microBump * 0.7));

        }

        // Detail waves ("waves within the waves", DETALJVÅGOR) — see
        // detailWaveGrad above. Heightfield normal = normalize(-dh/dx, 1,
        // -dh/dz), so the gradient is subtracted from the normal. Same
        // grazing-angle taming as shim/micro-chop, since it also feeds the
        // reflection-sensitive Nshim. Free when the dial is at 0.
        float detailCrest = 0.0;
        if (uDetailWaves > 0.001) {
          float dScale = max(uDetailScale, 0.05);
          vec2 dGrad = detailWaveGrad(vWorldPos.xz, uTime, dScale, shimDist, detailCrest);
          float dGraze = smoothstep(0.02, 0.15, NdotV);
          Nshim = normalize(Nshim - vec3(dGrad.x, 0.0, dGrad.y) * uDetailWaves * dGraze);
          detailCrest *= clamp(uDetailWaves, 0.0, 1.5);
        }

        // Foam (SKUM) — whitecaps where the swell crests high and steep,
        // plus smaller caps on the detail waves' own crests, broken up by
        // drifting fbm patches and a two-scale Voronoi "lace" so it reads
        // as clusters of bubbles: dense at the core of a crest, thinning to
        // an open lacy net at its edges, with faint residual streaks left
        // in the troughs. It drifts along with the wave direction. At
        // SKUMTÄCKNING 50% the crest/patch thresholds match the previous
        // HIGH-quality foam. Free when SKUM is 0.
        if (uFoamAmount > 0.001) {
          float cov = clamp(uFoamCoverage, 0.0, 1.0);
          float fScale = max(uFoamScale, 0.05);
          vec2 fDir = vec2(-sin(uDir), -cos(uDir));
          vec2 fp = (vWorldPos.xz - fDir * uTime * 0.35) / fScale;

          float slope = 1.0 - N.y;
          float crestLo = mix(1.1, 0.0, cov) * uAmp;
          float crestF = smoothstep(crestLo, crestLo + uAmp * 0.75 + 0.05, vWorldPos.y);
          // Patches (and lace below) fade to their average with distance
          // and at grazing view angles — where a pixel's footprint gets
          // longer than the pattern — instead of aliasing into speckle.
          float grazeFade = smoothstep(0.04, 0.3, NdotV);
          float farFade = (1.0 - smoothstep(25.0 * fScale, 90.0 * fScale, shimDist)) * grazeFade;
          float patches = mix(0.5, fbm(fp * 0.8 + vec2(uTime * 0.12, -uTime * 0.09)), farFade);
          float patchMask = smoothstep(0.55 - cov * 0.5, 0.95 - cov * 0.4, patches);

          float laceFade = (1.0 - smoothstep(8.0 * fScale, 35.0 * fScale, shimDist)) * grazeFade;
          float lace = 0.45;
          if (laceFade > 0.001) {
            float lace1 = 1.0 - smoothstep(0.0, 0.25, voronoiEdge(fp * 2.2));
            float lace2 = 1.0 - smoothstep(0.0, 0.18, voronoiEdge(fp * 5.3 + 17.0));
            lace = mix(0.45, max(lace1, lace2 * 0.7), laceFade);
          }

          float crestFoam = crestF * (0.35 + slope * 1.8);
          float capFoam = smoothstep(0.75 - cov * 0.35, 1.0, detailCrest) * 0.8;
          float core = clamp((crestFoam + capFoam) * patchMask, 0.0, 1.0);
          float f = core * mix(lace, 1.0, smoothstep(0.55, 0.95, core));
          f += lace * patchMask * patchMask * cov * 0.1;
          foam = clamp(f * uFoamAmount, 0.0, 1.0);
        }

        // Sky reflection — sample along the reflection vector so different
        // camera angles pick different sky bands (horizon vs zenith).
        vec3 R = reflect(-V, Nshim);
        float rUp = clamp(R.y, 0.0, 1.0);
        vec3 skyRef = mix(uHorizonColor, uSkyColor, pow(rUp, 0.65));

        // Selectable photo reflection: map the reflection direction to
        // equirectangular-ish UVs (azimuth → u, elevation → v) and sample a
        // real surface photo. Because R is built from the wave-perturbed
        // normal, the reflected image ripples and breaks up with the swell —
        // far cheaper than planar/SSR reflections but far richer than the flat
        // gradient. Modulated by daylight so it still darkens at night.
        if (uReflMix > 0.001) {
          vec2 reflUv = vec2(atan(R.z, R.x) * 0.15915494 + 0.5, clamp(1.0 - rUp, 0.0, 1.0));
          vec3 photo = rtEquirect(uReflTex, reflUv);
          float daylight = clamp(uSunDir.y + 0.35, 0.12, 1.15);
          // Keep the gradient's hue as a base (25%) so dawn/dusk still tints
          // the water; the photo supplies the detail (75%).
          vec3 envRefl = mix(skyRef, photo * daylight, 0.75);
          skyRef = mix(skyRef, envRefl, uReflMix);
        }

        // BÄTTRE LJUS: reflect the actual environment skybox (when one is
        // active) instead of the procedural gradient. Same equirect mapping
        // and Y rotation three.js uses for scene.background; the sRGB
        // texture samples come back linear, so re-encode them to match the
        // backdrop as displayed. Below-horizon reflections clamp to the
        // horizon row (that half of the panorama is ground, not sky).
        if (uEnvReflMix > 0.001) {
          float cr = cos(uEnvRotY);
          float sr = sin(uEnvRotY);
          vec3 Re = vec3(cr * R.x - sr * R.z, max(R.y, 0.0), sr * R.x + cr * R.z);
          Re = normalize(Re);
          vec2 envUv = vec2(atan(Re.z, Re.x) * 0.15915494 + 0.5, asin(Re.y) * 0.31830989 + 0.5);
          vec3 envCol = pow(rtEquirect(uEnvTex, envUv), vec3(1.0 / 2.2)) * uEnvTint;
          // DYGNSBYTE: cross-fade in the night skybox at dawn/dusk/night.
          if (uEnvNightMix > 0.001) {
            float crN = cos(uEnvRotYNight);
            float srN = sin(uEnvRotYNight);
            vec3 Rn = normalize(vec3(crN * R.x - srN * R.z, max(R.y, 0.0), srN * R.x + crN * R.z));
            vec2 nightUv = vec2(atan(Rn.z, Rn.x) * 0.15915494 + 0.5, asin(Rn.y) * 0.31830989 + 0.5);
            vec3 nightCol = pow(rtEquirect(uEnvTexNight, nightUv), vec3(1.0 / 2.2)) * uEnvTintNight;
            envCol = mix(envCol, nightCol, uEnvNightMix);
          }
          // SOLTONING: same sunrise/sunset glow as the backdrop dome.
          if (uEnvSunTint > 0.001) {
            vec3 Rw = normalize(vec3(R.x, max(R.y, 0.0), R.z));
            float toward = max(dot(normalize(Rw.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 0.0);
            float horizon = 1.0 - Rw.y;
            float shape = (0.35 + 0.65 * toward * toward) * (0.4 + 0.6 * horizon * horizon);
            float k = min(1.0, uEnvSunTint * mix(shape, 1.0, uEnvSunTintSpread));
            vec3 warm = uEnvSunTintColor;
            envCol *= mix(vec3(1.0), warm, k);
            envCol += warm * uEnvSunTint * pow(max(dot(Rw, normalize(uSunDir)), 0.0), mix(12.0, 3.0, uEnvSunTintSpread)) * 0.35;
          }
          skyRef = mix(skyRef, envCol, uEnvReflMix);
        }

        // NORRSKEN: the aurora reflected in the water — a soft band of its
        // light at the curtains' elevation, all around (the curtains ring
        // the whole sky); the wave normals in R break it up into streaks.
        if (uAuroraGlow.r + uAuroraGlow.g + uAuroraGlow.b > 0.0005) {
          vec3 Ra = normalize(vec3(R.x, max(R.y, 0.0), R.z));
          float el = asin(Ra.y);
          float bandW = 0.16 + 0.35 * uAuroraHeight;
          float k = exp(-pow((el - uAuroraElev) / bandW, 2.0));
          skyRef += uAuroraGlow * k;
        }

        // Refraction tint — view-dependent transmitted color. Straight down
        // we see into the deep hue; at grazing angles the shallow tint takes
        // over just before Fresnel flips everything to reflection.
        vec3 deepT = uWaterDeep * tint;
        vec3 shalT = uWaterShallow * tint;
        float refrMix = mix(0.15, 0.85, pow(1.0 - NdotV, 1.6));
        vec3 water = mix(deepT, shalT, refrMix);

        // ÄKTA KAUSTIK / optisk ljusbrytning: bend the view ray through the
        // surface with real Snell's law (air->water, IOR 1.333) and see how
        // far it has to travel to reach the seafloor. Near-vertical looks
        // into shallow water land close by, so the true sand tint shows
        // through instead of the fixed deep/shallow gradient; steep angles
        // or deep water travel far enough that the approximation fades back
        // to the plain gradient.
        if (uRefraction > 0.001) {
          vec3 refr = refract(-V, N, 1.0 / 1.333);
          if (dot(refr, refr) > 0.0001) {
            float travel = uFloorDepth / max(0.05, -refr.y);
            float seeBottom = clamp(1.0 - travel / 45.0, 0.0, 1.0);
            vec3 bottomTint = uFloorColor * clamp(uSunDir.y + 0.3, 0.2, 1.0) * tint;
            water = mix(water, bottomTint, seeBottom * 0.6 * uRefraction);
          }
        }

        // Subsurface scattering — light bleeding through wave crests
        float height = clamp((vWorldPos.y + 1.0) / 3.0, 0.0, 1.0);
        vec3 sss = uSunColor * pow(height, 2.0) * 0.35 * clamp(uSunDir.y + 0.2, 0.0, 1.0);
        water += sss * tint;

        // Specular sun glint — Blinn-Phong with shimmer-perturbed normal so
        // sparkle scatters realistically. Sharpen when sun is low (long glitter
        // path across the surface), soften at noon.
        vec3 H = normalize(L + V);
        float sunElev = clamp(uSunDir.y, 0.0, 1.0);
        float shin = mix(220.0, 80.0, sunElev);
        float spec = pow(max(dot(Nshim, H), 0.0), shin);
        float grazeBoost = 1.0 + (1.0 - NdotV) * 1.5;
        vec3 sun = uSunColor * spec * clamp(uSunDir.y + 0.2, 0.0, 1.0)
                   * 2.8 * grazeBoost * (1.0 - uUnderwater) * (1.0 - foam * 0.8);

        // Reflective share of this pixel (sky/photo Fresnel term) — kept
        // around post-mix so the alpha/compositing step below can tell it
        // apart from the transmitted water body.
        float reflAmt = fres * (1.0 - uUnderwater * 0.85);

        // Wave background (VÅGBAKGRUND / BAKGRUNDENS OPACITET): the
        // transmitted water body is the "background" the wave texture —
        // Fresnel sky/photo reflection and sun glints — sits on. Its color
        // can be swapped for a flat custom one (lit by daylight), and its
        // opacity bgOp lowered independently: at 0 the fill is fully
        // transparent and only the reflections/glints (and foam, below)
        // remain. Kept in premultiplied form so bgOp = 1 reproduces the
        // plain mix(water, skyRef, reflAmt) + sun exactly.
        vec3 fillCol = mix(water, uWaveBgCustomColor * clamp(uSunDir.y + 0.45, 0.3, 1.0),
                           clamp(uWaveBgCustom, 0.0, 1.0));
        float bgOp = clamp(uWaveBgOpacity, 0.0, 1.0);
        vec3 bodyPremult = skyRef * reflAmt + sun + fillCol * (1.0 - reflAmt) * bgOp;
        float sunA = clamp(dot(sun, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
        float texAlpha = clamp(reflAmt + sunA * (1.0 - reflAmt), 0.0, 1.0);
        float fillAlpha = mix(texAlpha, 1.0, bgOp);
        vec3 col = bodyPremult / max(fillAlpha, 1e-4);

        // VÅGMATERIAL = RAYTRACED: Evan Wallace's raytraced surface (see
        // RT_WATER_GLSL) — real reflected/refracted rays against the sky,
        // sun and caustic-lit seafloor, on top of the same wave normal.
        // gl_FrontFacing tells the air side (mesh faces up) from below.
        if (uRtMix > 0.001) {
          // A custom water body color replaces the default blue scatter.
          vec3 rtScatter = mix(mix(deepT, shalT, 0.35),
                               uWaveBgCustomColor * clamp(uSunDir.y + 0.45, 0.3, 1.0),
                               clamp(uWaveBgCustom, 0.0, 1.0));
          vec3 rtCol = rtShadeWater(N, vWorldPos, cameraPosition, gl_FrontFacing, rtScatter, vRtAo);
          // A single ray only finds the sun's tiny disc; keep half the
          // Blinn-Phong glitter for the sub-pixel facets it can't resolve.
          rtCol += sun * 0.5;
          col = mix(col, rtCol, uRtMix);
          // Raytraced refraction is a full water body: no see-through fill.
          // Unless a custom water body is set, whose opacity still applies.
          fillAlpha = mix(fillAlpha, mix(1.0, bgOp, clamp(uWaveBgCustom, 0.0, 1.0)), uRtMix);
        }

        // Selectable sphere-map ("matcap") material — a distinct, glossier
        // look the user opts into per VÅGMATERIAL, blended on top of the
        // regular Fresnel/sky shading rather than replacing it outright.
        if (uSphereMix > 0.001) {
          col = mix(col, sphereMapShade(Nshim, fillCol), uSphereMix);
        }

        // MOLNYTA: shade the surface as a sea of clouds instead of water —
        // drifting fbm puffs, pushed around by the wave normals and lifted
        // on the crests, lit from the sun's side in the palette's colors.
        float cloudCover = 1.0;
        if (uCloudSurface > 0.001) {
          vec2 cp = vWorldPos.xz * 0.035 + N.xz * 0.3 + vec2(uTime * 0.012, uTime * 0.007);
          float n1 = fbm(cp);
          float n2 = fbm(cp * 2.6 + vec2(3.1, 7.7) - uTime * 0.01);
          float puff = smoothstep(0.2, 0.8, n1 * 0.65 + n2 * 0.35 + (height - 0.5) * 0.35);
          // Light from the sun's side of each puff (approximated by stepping
          // the noise toward the sun), soft at night.
          float toward = fbm(cp + normalize(L.xz + 1e-4) * 0.08);
          float lit = clamp(0.55 + (n1 - toward) * 3.0 + dot(N, L) * 0.25, 0.0, 1.0);
          float day = clamp(L.y + 0.35, 0.15, 1.1);
          vec3 sunTone = uSunColor / max(max(uSunColor.r, uSunColor.g), max(uSunColor.b, 1e-3));
          vec3 litCol = mix(vec3(1.0), sunTone, 0.3) * day;
          // Shaded sides stay a cool blue-grey (the sky's fill light), so
          // only the lit sides pick up the sunrise/sunset color.
          vec3 shadowCol = mix(uSkyColor, vec3(0.62, 0.67, 0.78), 0.6) * (0.5 + 0.35 * day) + 0.04;
          vec3 cloudCol = mix(shadowCol, litCol, lit * (0.55 + 0.45 * puff));
          // Thin gaps between puffs let whatever is below show through.
          cloudCover = 0.2 + 0.8 * smoothstep(0.1, 0.65, puff);
          col = mix(col, cloudCol, uCloudSurface);
        }

        // Optional tint of the shaded material, distinct from the wave
        // background fill and the flat color-picker overlay below.
        col = mix(col, uSurfaceTintColor, clamp(uSurfaceTintOpacity, 0.0, 1.0));

        // The color picker's flat uOverlayColor and the whitecap foam are
        // *not* folded into col here — they're composited as their own
        // layers, on top of the shaded water body, further down (see the
        // Translucency block below) so they stay visible independently of
        // how transparent uOpacity makes the body underneath.

        // Final surface color adjustment (independent of internal tint).
        col *= uSurfBright;
        float sg = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(sg), col, uSurfSat);

        // Underwater tone-down: desaturate + darken, pulled toward tinted deep hue.
        if (uUnderwater > 0.0) {
          float g = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 muted = mix(vec3(g), deepT * 1.1, 0.55) * (1.0 - 0.35 * uUnderwater);
          // The RAYTRACED material already absorbs along the view ray and
          // shows Snell's window, so it mostly skips this flat tone-down.
          col = mix(col, muted, clamp(uUnderwater, 0.0, 1.0) * (1.0 - 0.8 * uRtMix));
        }

        // Grumlighet (turbidity): once submerged, real depth-based fog on
        // top of the flat tone-down above so diving deeper into murky water
        // keeps getting hazier instead of plateauing at the same fixed
        // darken. This plane is small and finely tessellated (unlike the
        // seafloor), so a plain interpolated-position distance is accurate
        // here — no depth-buffer reconstruction needed.
        if (uTurbidity > 0.001 && uUnderwater > 0.001) {
          float distC = length(cameraPosition - vWorldPos);
          float murk = clamp(1.0 - exp(-distC * uTurbidity * 0.01), 0.0, 0.95) * uUnderwater;
          col = mix(col, deepT * 0.55, murk);
        }

        // VATTENGLÖD: a soft emissive glow from inside the water, strongest
        // on crests and foam and slowly breathing across the surface so it
        // reads as lit water rather than a flat overlay.
        if (uGlow > 0.001) {
          float breathe = 0.85 + 0.15 * sin(uTime * 1.3 + vWorldPos.x * 0.3 + vWorldPos.z * 0.2);
          float glowAmt = uGlow * (0.45 + 0.55 * height + foam * 0.8) * breathe;
          col += uGlowColor * glowAmt * (1.0 - 0.5 * uUnderwater);
        }

        // FYRVERKERILJUS: each burst lights the water in its color — a soft
        // diffuse wash plus glints and a long reflection streak on the waves.
        for (int i = 0; i < ${FIREWORKS_LIGHTS}; i++) {
          vec3 fc = uFwLightCol[i];
          if (fc.r + fc.g + fc.b < 0.01) continue;
          vec3 toL = uFwLightPos[i].xyz - vWorldPos;
          float d2 = max(dot(toL, toL), 1.0);
          vec3 Lf = toL * inversesqrt(d2);
          vec3 E = fc / d2;
          float diff = max(dot(N, Lf), 0.0);
          vec3 Rf = reflect(-V, N);
          float rl = max(dot(Rf, Lf), 0.0);
          float spec = pow(rl, 30.0) * 0.8 + pow(rl, 300.0) * 3.0;
          float fres = 0.25 + 0.75 * pow(1.0 - NdotV, 3.0);
          col += E * (diff * 0.12 + spec * fres) * (1.0 - 0.6 * uUnderwater);
        }

        // Translucency — uOpacity controls how see-through the water is.
        // The water is built from three independent layers, each composited
        // "over" the last with its own alpha (standard Porter-Duff, kept in
        // premultiplied form — see mat.premultipliedAlpha below), instead of
        // one flat mix of everything into a single alpha. That's what makes
        // uOpacity actually empty the shaded body out to nothing rather than
        // leaving a residual tinted haze:
        //   1. body  — col as shaded above (tint, reflection, sun, sphere
        //      material, underwater tone-down, turbidity). Alpha is
        //      bodyAlpha, plain uOpacity with no boost: 0 is fully gone, 1
        //      is fully opaque, and every value between fades linearly —
        //      times fillAlpha, which drops below 1 only where the wave
        //      background's own opacity (uWaveBgOpacity) empties the fill.
        //   2. paint — the color picker's flat uOverlayColor (WaterColorPicker
        //      in SettingsPanel.tsx). Alpha is uWaterColorAlpha ("COLOR
        //      STRENGTH") times visGate — deliberately *not* multiplied by
        //      bodyAlpha, so a chosen color reads as paint sitting on top of
        //      however transparent the water is, not something that fades
        //      away at the same rate the body does.
        //   3. foam — whitecap highlights, alpha is the foam strength
        //      computed above times visGate, unaffected by uSurfBright/
        //      uSurfSat/underwater toning (those apply to the body only).
        // visGate is a curve that's exactly 0 at uOpacity = 0 (so paint and
        // foam still respect "0 = fully invisible", same as VATTENYTA/
        // hideWater) but rises to ~1 almost immediately after, so neither
        // layer fades proportionally with the body — they stay visible
        // through fairly transparent water instead of thinning out with it.
        // RAYTRACED: the body is opaque — its refraction already shows what's
        // behind the water, and OPACITY sets clarity instead (see rtAbsorb).
        // 0 still hides the water entirely.
        float bodyAlpha = clamp(mix(uOpacity, step(0.001, uOpacity), uRtMix), 0.0, 1.0);
        float visGate = pow(bodyAlpha, 0.35);

        // MOLNYTA swaps the wave background's fill for the clouds' own cover.
        float bodyA = bodyAlpha * mix(fillAlpha, cloudCover, uCloudSurface);
        vec3 premult = col * bodyA;
        float alpha = bodyA;

        float paintAlpha = clamp(uWaterColorAlpha, 0.0, 1.0) * visGate;
        premult = uOverlayColor * paintAlpha + premult * (1.0 - paintAlpha);
        alpha = paintAlpha + alpha * (1.0 - paintAlpha);

        float foamAlpha = clamp(foam * 0.85 * (1.0 - uUnderwater), 0.0, 1.0) * visGate;
        vec3 foamCol = uFoamColor * clamp(uSunDir.y + 0.45, 0.3, 1.0);
        premult = foamCol * foamAlpha + premult * (1.0 - foamAlpha);
        alpha = foamAlpha + alpha * (1.0 - foamAlpha);

        gl_FragColor = vec4(premult, alpha);
      }
    `;

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      // The fragment shader writes premultiplied color (see the alpha/
      // compositing block above) so lowering uOpacity fades the tinted
      // water body toward whatever's behind it without dimming the
      // reflection/foam that's blended on top.
      premultipliedAlpha: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    mat.forceSinglePass = true;
    const ocean = new THREE.Mesh(geo, mat);
    // Stays at scale 1 — see OCEAN_FAR_INNER_RADIUS above. The YTA (surface
    // area) dial no longer touches this near tier, only farOcean below.
    oceanRef.current = ocean;
    scene.add(ocean);

    // Coarse far tier: reuses the same material (so it shades identically)
    // over a low-segment ring whose outer radius YTA/surfaceArea controls,
    // to push the horizon edge out. Safe to be coarse because by the time
    // waves reach this tier's (fixed) inner edge, ampFade (see vertex
    // shader) has already faded their amplitude to exactly 0 — it only ever
    // renders flat water, so it needs no more tessellation than the
    // equally-flat seafloor below.
    const farOcean = new THREE.Mesh(
      buildFarOceanGeometry(
        waterPlaneExtent(
          waterFullWorldRef.current,
          worldBoundarySizeRef.current,
          surfaceAreaRef.current,
        ),
      ),
      mat,
    );
    // RAYTRACED refraction: copy the frame drawn so far (everything behind
    // the water) just before whichever ocean tier draws first.
    const captureRtBackground = () => raytracedWater.captureBackground();
    ocean.onBeforeRender = captureRtBackground;
    farOcean.onBeforeRender = captureRtBackground;
    farOceanRef.current = farOcean;
    scene.add(farOcean);

    // Optional seafloor beneath the ocean plane. ShaderMaterial gör den
    // procedurellt strukturerad (sandbankar, småsten, kaustik) när uTextured=1.
    // Stor nog att alltid nå bortom det maximala FJÄRRSIKT-värdet (300 000) så
    // att botten aldrig klipps av mot en synlig kant innan horisonten — helt
    // ofarligt prestandamässigt eftersom golvet är platt (ingen vertex-
    // förskjutning, bara fragment-shadad färg), så färre segment räcker på
    // den enorma ytan.
    // Fine cells under the camera, coarse ones at the edge — see
    // lib/densePlane.ts for the seam/stretch this avoids.
    const floorGeo = buildCenterDensePlane(FLOOR_SIZE);
    // Real CC0 sand photo (ambientCG Ground054, 512px) – loaded lazily so the
    // scene renders even if the CDN request is slow. Starts as procedural
    // grain so a missing photo (it only exists on Lovable's hosting) never
    // samples as black — see lib/sandTexture.ts.
    const sandTex = createSandTexture(
      sandTextureAsset.url,
      renderer.capabilities.getMaxAnisotropy?.() ?? 4,
    );

    const floorUniforms = {
      uColor: { value: new THREE.Color(0xd8c078) },
      uTextured: { value: 0 },
      uLighting: { value: 1 },
      uClouds: { value: 0 },
      uCloudScale: { value: 1 },
      uCloudScroll: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSunDir: { value: uniforms.uSunDir.value },
      uSandTex: { value: sandTex },
      uSandScale: { value: 0.35 }, // ~1 tile per 2.9 m så kornen syns
      // Grumlighet (turbidity): optional murkiness for the geometry seen
      // below the water line — see uTurbidity handling in the fragment
      // shader for details.
      uTurbidity: { value: 0 },
      uUnderwater: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a2a3a) },
      uCamNear: { value: camNearRef.current },
      uCamFar: { value: camFarRef.current },
      // ÄKTA KAUSTIK — see uCausticsOn handling in the fragment shader
      // above. uSunColor/uFftWave/uFftPhase share the ocean's own uniform
      // value objects so they never drift out of sync with the visible
      // surface's wave state.
      uCausticsOn: { value: 0 },
      uSunColor: { value: uniforms.uSunColor.value },
      uFftWave: { value: fftWaveData },
      uFftPhase: { value: fftPhaseData },
      uCausticAmp: { value: waveAmp },
      uCausticFreq: { value: effectiveWaveFreq(waveFreq, waveTravel) },
      uCausticDepth: { value: 14 },
      uOpacity: { value: 1 },
      ...raytracedWater.uniforms,
    };
    raytracedWater.uniforms.uRtSandTex.value = sandTex;
    raytracedWater.initCaustics(waveGlsl, uniforms);
    const floorMat = new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        varying vec3 vWorld;
        uniform vec3 uColor;
        uniform float uTextured;
        uniform float uLighting;
        uniform float uClouds;
        uniform vec2 uCloudScroll;
        uniform float uCloudScale;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform sampler2D uSandTex;
        uniform float uSandScale;
        uniform float uTurbidity;
        uniform float uUnderwater;
        uniform vec3 uFogColor;
        uniform float uCamNear;
        uniform float uCamFar;
        // ÄKTA KAUSTIK: real Snell's-law refraction + ray-density caustics,
        // driven by the same FFT wave spectrum the ocean surface itself
        // renders with (see uFftWave/uFftPhase in the ocean vertex shader,
        // src/lib/ocean/fftOceanSpectrum.ts) — off by default since it costs
        // several extra wave-sum evaluations per seafloor fragment.
        uniform float uCausticsOn;
        uniform vec3 uSunColor;
        uniform vec4 uFftWave[${FFT_WAVE_COUNT}];
        uniform float uFftPhase[${FFT_WAVE_COUNT}];
        uniform float uCausticAmp;
        uniform float uCausticFreq;
        uniform float uCausticDepth;
        // Per-mesh fade-in/out multiplier (see uOpacity in floorUniforms/
        // midCloudUniforms/skyCloudUniforms) — lets each cloud layer (the
        // main mid/sky decks and VÄRLDSGRÄNS's extra y-extension layers,
        // each with its own material instance) ease in/out independently
        // instead of popping visible/invisible, at MOLN TONING's rate.
        uniform float uOpacity;
        // RAYTRACED material: caustics, soft shadow and AO from
        // RaytracedWater (uRtMix = 0 leaves the floor untouched).
        ${RT_FLOOR_GLSL}

        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
        float vnoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0,0.0));
          float c = hash(i + vec2(0.0,1.0));
          float d = hash(i + vec2(1.0,1.0));
          vec2 u = f*f*(3.0-2.0*f);
          return mix(a,b,u.x) + (c-a)*u.y*(1.0-u.x) + (d-b)*u.x*u.y;
        }
        float fbm(vec2 p){
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 5; i++) {
            v += a * vnoise(p);
            p *= 2.02; a *= 0.5;
          }
          return v;
        }

        // Same FFT ocean-spectrum sum used by the water surface's vertex
        // shader (kept in sync via the shared FFT_WAVE_COUNT/K_ALIAS_FADE_GLSL
        // constants), so the seafloor caustics below are driven by the
        // actual live wave state rather than independent decorative noise.
        float kAliasFade(vec2 k) {
          return 1.0 - smoothstep(${K_ALIAS_FADE_GLSL.start}, ${K_ALIAS_FADE_GLSL.end}, length(k));
        }
        float fftHeight(vec2 xz, float t) {
          float h = 0.0;
          for (int i = 0; i < ${FFT_WAVE_COUNT}; i++) {
            vec4 w = uFftWave[i];
            vec2 k = w.xy * uCausticFreq;
            h += w.z * kAliasFade(k) * cos(k.x * xz.x + k.y * xz.y - w.w * t + uFftPhase[i]);
          }
          return h;
        }

        // Real caustics: refract the sun ray through the true wave-surface
        // normal at three neighboring points (finite differences of
        // fftHeight) and measure how much the resulting rays converge
        // (bright focus) or spread apart (dim) by the time they reach the
        // seafloor — the actual ray-density mechanism real underwater
        // caustics come from, applied to this scene's live wave field.
        float causticIntensity(vec2 xz) {
          float e = 0.5;
          float h0  = fftHeight(xz, uTime) * uCausticAmp;
          float hx  = fftHeight(xz + vec2(e, 0.0), uTime) * uCausticAmp;
          float hz  = fftHeight(xz + vec2(0.0, e), uTime) * uCausticAmp;
          float hxx = fftHeight(xz + vec2(2.0 * e, 0.0), uTime) * uCausticAmp;
          float hxz = fftHeight(xz + vec2(e, e), uTime) * uCausticAmp;
          float hzz = fftHeight(xz + vec2(0.0, 2.0 * e), uTime) * uCausticAmp;

          vec3 n0 = normalize(vec3(h0 - hx, e, h0 - hz));
          vec3 nx = normalize(vec3(hx - hxx, e, hx - hxz));
          vec3 nz = normalize(vec3(hz - hxz, e, hz - hzz));

          vec3 sunDirN = normalize(uSunDir);
          float eta = 1.0 / 1.333; // air -> water
          vec3 r0 = refract(-sunDirN, n0, eta);
          vec3 rx = refract(-sunDirN, nx, eta);
          vec3 rz = refract(-sunDirN, nz, eta);

          float depth0 = max(0.1, uCausticDepth - h0);
          float depthx = max(0.1, uCausticDepth - hx);
          float depthz = max(0.1, uCausticDepth - hz);

          vec2 hit0 = xz + r0.xz * (depth0 / max(0.05, -r0.y));
          vec2 hitx = (xz + vec2(e, 0.0)) + rx.xz * (depthx / max(0.05, -rx.y));
          vec2 hitz = (xz + vec2(0.0, e)) + rz.xz * (depthz / max(0.05, -rz.y));

          vec2 edge1 = hitx - hit0;
          vec2 edge2 = hitz - hit0;
          float refractedArea = abs(edge1.x * edge2.y - edge1.y * edge2.x);
          float undisturbedArea = e * e;
          float intensity = clamp(undisturbedArea / max(refractedArea, 0.02), 0.0, 8.0);
          return pow(intensity, 1.3);
        }

        // Grumlighet (turbidity): murks up whatever is visible below the
        // water line — suspended particles both dim/desaturate light overall
        // (a flat mix toward the fog tint, independent of distance) and
        // scatter it more the further away / the more submerged the camera
        // is, swallowing detail into a patchy haze. uTurbidity=0 reproduces
        // the exact original look; the fbm patchiness keeps dense turbidity
        // from reading as a flat, unnaturally uniform curtain.
        vec3 applyTurbidity(vec3 col) {
          if (uTurbidity <= 0.001) return col;
          // Distance from the depth buffer, not from interpolating vWorld:
          // this seafloor is one huge plane whose outer vertices sit
          // thousands of units apart (lib/densePlane.ts keeps the cells
          // under the camera small, but not the far ones). A triangle with
          // one corner almost underfoot and the other two kilometers away
          // makes the rasterizer's perspective-correct interpolation of any
          // world-space varying (vWorld included) collapse — every nearby
          // fragment was reading back thousands of units "away". Rebuilding
          // linear view depth from gl_FragCoord.z sidesteps that entirely.
          float ndcZ = gl_FragCoord.z * 2.0 - 1.0;
          float distC = (2.0 * uCamNear * uCamFar) / (uCamFar + uCamNear - ndcZ * (uCamFar - uCamNear));
          // At a level, near-horizon gaze the grazing angle over this huge
          // seafloor plane means most on-screen "floor" pixels are actually
          // hundreds/thousands of units away, so the density has to be tiny
          // — this keeps nearby sand (tens of units) essentially clear even
          // at uTurbidity=1, only swallowing the far distance into haze, and
          // thickens noticeably once the camera itself is submerged.
          float density = uTurbidity * (0.0012 + 0.006 * uUnderwater);
          float fogAmt = clamp(1.0 - exp(-distC * density), 0.0, 0.92);
          float patchy = fbm(vWorld.xz * 0.06 + uTime * 0.015);
          fogAmt *= 0.75 + 0.35 * patchy;
          vec3 muted = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), uFogColor, 0.6);
          col = mix(col, muted, uTurbidity * 0.3);
          col = mix(col, uFogColor, fogAmt);
          return col;
        }

        void main(){
          if (uClouds > 0.5) {
            vec2 p = vWorld.xz * (0.025 / max(uCloudScale, 0.05)) + uCloudScroll;
            float n = fbm(p);
            float cloud = smoothstep(0.45, 0.78, n);
            if (cloud < 0.01) discard;
            // Mild ljus/skugga för volym.
            float shade = 0.85 + 0.25 * fbm(p * 2.3 + 5.0);
            vec3 col = uColor * shade;
            col = applyTurbidity(col);
            gl_FragColor = vec4(col, cloud * uOpacity);
            return;
          }
          vec3 base = uColor;
          if (uTextured > 0.001) {
            vec2 uv0 = vWorld.xz * uSandScale;
            vec3 s1 = texture2D(uSandTex, uv0).rgb;
            mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
            vec3 s2 = texture2D(uSandTex, rot * uv0 * 0.25 + 0.13).rgb;
            vec3 sand = (s1 + s2) * 0.5;
            sand = (sand - 0.5) * 1.15 + 0.55;
            sand *= uColor * 1.9;
            sand = clamp(sand, 0.0, 1.6);
            vec2 p = vWorld.xz;
            float caustic = 0.0;
            caustic += sin(p.x*0.9 + uTime*0.7 + vnoise(p*0.4)*4.0);
            caustic += sin(p.y*0.85 - uTime*0.55 + vnoise(p*0.35 + 3.1)*4.0);
            caustic = pow(max(0.0, caustic*0.5 + 0.5), 3.0);
            // RAYTRACED supplies its own caustics (rtFloorLight below).
            caustic *= 1.0 - uRtMix;
            if (uCausticsOn > 0.001) {
              float realCaustic = causticIntensity(p) * clamp(uSunDir.y + 0.15, 0.0, 1.0) * (1.0 - uRtMix);
              caustic = mix(caustic, realCaustic, uCausticsOn);
              sand += uSunColor * caustic * 0.22 * uCausticsOn;
              sand += vec3(0.95, 0.88, 0.7) * caustic * 0.22 * (1.0 - uCausticsOn);
            } else {
              sand += vec3(0.95, 0.88, 0.7) * caustic * 0.22;
            }
            base = mix(uColor, sand, clamp(uTextured, 0.0, 1.0));
          }
          if (uRtMix > 0.001) {
            base *= mix(vec3(1.0), rtFloorLight(vWorld, uSunDir, uSunColor), uRtMix);
          }
          base *= uLighting;
          base = applyTurbidity(base);
          gl_FragColor = vec4(base, 1.0);
        }
      `,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -14;
    floor.visible = false;
    // Rendera botten före vattenytan så att ocean's transparens alltid
    // blandar mot botten – även när floor själv är alpha-blend (moln-läget).
    floor.renderOrder = -2;
    scene.add(floor);

    // Mid-water drifting cloud layer (separate mesh, reuses cloud shader path).
    // Same generous size as the floor for the same reason — no visible edge
    // before the horizon regardless of FJÄRRSIKT.
    const midCloudGeo = buildCenterDensePlane(200000);
    const midCloudUniforms = {
      uColor: { value: new THREE.Color(0xffffff) },
      uTextured: { value: 0 },
      uClouds: { value: 1 },
      uCloudScale: { value: 1 },
      uCloudScroll: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSunDir: { value: uniforms.uSunDir.value },
      uSandTex: { value: sandTex },
      uSandScale: { value: 0.35 },
      uTurbidity: { value: 0 },
      uUnderwater: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a2a3a) },
      uCamNear: { value: camNearRef.current },
      uCamFar: { value: camFarRef.current },
      uOpacity: { value: 0 },
    };
    const midCloudMat = new THREE.ShaderMaterial({
      uniforms: midCloudUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: floorMat.vertexShader,
      fragmentShader: floorMat.fragmentShader,
    });
    const midClouds = new THREE.Mesh(midCloudGeo, midCloudMat);
    midClouds.position.y = -7;
    midClouds.visible = false;
    midClouds.renderOrder = -1;
    const cloudScale0 = surfaceAreaRef.current / CLOUD_BASE_SIZE;
    midClouds.scale.set(cloudScale0, 1, cloudScale0);
    midCloudsMeshRef.current = midClouds;
    scene.add(midClouds);

    // Sky clouds — same drifting fbm layer as the mid-water clouds, but
    // parked high overhead instead of underwater, so the procedural sky
    // gets a proper cloud deck. Reuses the floor cloud shader verbatim.
    // Same extent as the seafloor (FLOOR_SIZE), not YTA-scaled — the top
    // layer covers exactly as much as the bottom.
    const skyCloudGeo = buildCenterDensePlane(FLOOR_SIZE);
    const skyCloudUniforms = {
      uColor: { value: new THREE.Color(0xffffff) },
      uTextured: { value: 0 },
      uClouds: { value: 1 },
      uCloudScale: { value: 1 },
      uCloudScroll: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSunDir: { value: uniforms.uSunDir.value },
      uSandTex: { value: sandTex },
      uSandScale: { value: 0.35 },
      uTurbidity: { value: 0 },
      uUnderwater: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a2a3a) },
      uCamNear: { value: camNearRef.current },
      uCamFar: { value: camFarRef.current },
      uOpacity: { value: 0 },
    };
    const skyCloudMat = new THREE.ShaderMaterial({
      uniforms: skyCloudUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: floorMat.vertexShader,
      fragmentShader: floorMat.fragmentShader,
    });
    const skyClouds = new THREE.Mesh(skyCloudGeo, skyCloudMat);
    skyClouds.position.y = 150;
    skyClouds.visible = false;
    skyClouds.renderOrder = -1;
    skyCloudsMeshRef.current = skyClouds;
    scene.add(skyClouds);

    // TORNADO CLOUD: an optional funnel-shaped cloud mesh wrapping whichever
    // of GUNGA's or NOCLIP's own tornado spin is active (see
    // tornadoCloudActive/tornadoCloudX/Y/Z/Radius/Angle in the physics loop
    // below). A unit cylinder tapering from a wide top (radius 1) to a
    // narrow tip (radius TORNADO_CLOUD_TIP_RATIO) — scaled per-frame to the
    // active mode's own *TornadoRadius, so one mesh serves both. Reuses the
    // exact same fbm "clouds" shader as the mid/sky cloud decks (uClouds=1
    // below), just painted onto a cone instead of a flat plane; rotating it
    // to the tornado's own spin angle each frame shifts the world-space
    // fbm sampling across its surface, reading as the funnel visibly
    // churning as it spins instead of a static, decal-like texture.
    const tornadoCloudGeo = new THREE.CylinderGeometry(1, TORNADO_CLOUD_TIP_RATIO, 1, 28, 12, true);
    const tornadoCloudUniforms = {
      uColor: { value: new THREE.Color(0x9aa4ad) },
      uTextured: { value: 0 },
      uClouds: { value: 1 },
      uCloudScale: { value: 1 },
      uCloudScroll: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSunDir: { value: uniforms.uSunDir.value },
      uSandTex: { value: sandTex },
      uSandScale: { value: 0.35 },
      uTurbidity: { value: 0 },
      uUnderwater: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a2a3a) },
      uCamNear: { value: camNearRef.current },
      uCamFar: { value: camFarRef.current },
      uOpacity: { value: 0 },
    };
    const tornadoCloudMat = new THREE.ShaderMaterial({
      uniforms: tornadoCloudUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: floorMat.vertexShader,
      fragmentShader: floorMat.fragmentShader,
    });
    const tornadoCloud = new THREE.Mesh(tornadoCloudGeo, tornadoCloudMat);
    tornadoCloud.visible = false;
    tornadoCloudMeshRef.current = tornadoCloud;
    scene.add(tornadoCloud);

    // BODYFLIGHT updraft: specks of spray/dust blown up from the ground in a
    // column round the body, rising at the updraft's own speed. Positions
    // are world space and updated in animate(); only the first n (scaled by
    // LUFTSTRÖM) are drawn, so a stronger updraft shows more of them.
    const bodyflightParticlePos = new Float32Array(BODYFLIGHT_MAX_PARTICLES * 3);
    // Each particle's share (0.45..1) of the updraft's speed, so they don't
    // all rise in lockstep.
    const bodyflightParticleSpeed = new Float32Array(BODYFLIGHT_MAX_PARTICLES);
    for (let i = 0; i < BODYFLIGHT_MAX_PARTICLES; i++) {
      bodyflightParticleSpeed[i] = 0.45 + Math.random() * 0.55;
    }
    const bodyflightParticleAttr = new THREE.BufferAttribute(bodyflightParticlePos, 3);
    bodyflightParticleAttr.setUsage(THREE.DynamicDrawUsage);
    const bodyflightParticleGeo = new THREE.BufferGeometry();
    bodyflightParticleGeo.setAttribute("position", bodyflightParticleAttr);
    bodyflightParticleGeo.setDrawRange(0, 0);
    // Soft round dot instead of PointsMaterial's default hard square.
    const bodyflightDotCanvas = document.createElement("canvas");
    bodyflightDotCanvas.width = bodyflightDotCanvas.height = 32;
    {
      const ctx = bodyflightDotCanvas.getContext("2d");
      if (ctx) {
        const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.4, "rgba(255,255,255,0.6)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 32, 32);
      }
    }
    const bodyflightDotTex = new THREE.CanvasTexture(bodyflightDotCanvas);
    const bodyflightParticleMat = new THREE.PointsMaterial({
      map: bodyflightDotTex,
      color: 0xf2f8ff,
      size: 0.6,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const bodyflightParticles = new THREE.Points(bodyflightParticleGeo, bodyflightParticleMat);
    bodyflightParticles.frustumCulled = false;
    bodyflightParticles.visible = false;
    scene.add(bodyflightParticles);
    let bodyflightParticleFade = 0;
    let bodyflightParticlesSeeded = false;

    // SWING CORD: a soft rope from the chosen "-hook" down to the camera,
    // rebuilt every frame as a thin tube along a sagging, lagging curve.
    const CORD_PTS = 20;
    const CORD_SIDES = 6;
    const cordPos = new Float32Array(CORD_PTS * CORD_SIDES * 3);
    const cordGeo = new THREE.BufferGeometry();
    cordGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(cordPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    {
      const idx: number[] = [];
      for (let i = 0; i < CORD_PTS - 1; i++) {
        for (let j = 0; j < CORD_SIDES; j++) {
          const a = i * CORD_SIDES + j;
          const b = i * CORD_SIDES + ((j + 1) % CORD_SIDES);
          const c = (i + 1) * CORD_SIDES + j;
          const d = (i + 1) * CORD_SIDES + ((j + 1) % CORD_SIDES);
          idx.push(a, c, b, b, c, d);
        }
      }
      cordGeo.setIndex(idx);
    }
    const cordMat = new THREE.MeshStandardMaterial({
      color: "#d8c9a6",
      roughness: 0.9,
      metalness: 0,
    });
    const cordMesh = new THREE.Mesh(cordGeo, cordMat);
    cordMesh.frustumCulled = false;
    cordMesh.visible = false;
    scene.add(cordMesh);
    const cordLag = new THREE.Vector3();
    const cordPrevEnd = new THREE.Vector3();
    let cordHadPrev = false;
    const cordColorObj = new THREE.Color();
    const _cA = new THREE.Vector3();
    const _cB = new THREE.Vector3();
    const _cP = new THREE.Vector3();
    const _cT = new THREE.Vector3();
    const _cN = new THREE.Vector3();
    const _cBi = new THREE.Vector3();
    const updateSwingCord = (hook: THREE.Vector3 | null, end: THREE.Vector3, dtS: number) => {
      const thickness = swingCordThicknessRef.current;
      if (!hook || thickness <= 0.0005) {
        cordMesh.visible = false;
        cordHadPrev = false;
        return;
      }
      const soft = Math.max(0, Math.min(1, swingCordSoftnessRef.current));
      // Trail behind the attach point's motion (spring-smoothed velocity).
      if (cordHadPrev && dtS > 1e-5) {
        _cA.copy(end).sub(cordPrevEnd).divideScalar(dtS);
        _cA.multiplyScalar(-soft * 0.12);
        cordLag.lerp(_cA, 1 - Math.exp(-dtS / 0.25));
      } else cordLag.set(0, 0, 0);
      cordPrevEnd.copy(end);
      cordHadPrev = true;
      const dist = hook.distanceTo(end);
      const maxLag = dist * 0.35 * soft;
      if (cordLag.length() > maxLag) cordLag.setLength(maxLag);
      const sag = soft * dist * 0.12;
      const r = thickness / 2;
      for (let i = 0; i < CORD_PTS; i++) {
        const u = i / (CORD_PTS - 1);
        const bow = Math.sin(Math.PI * u);
        _cP.lerpVectors(hook, end, u).addScaledVector(cordLag, bow);
        _cP.y -= sag * bow;
        // Tangent from neighbors → ring basis.
        const u0 = Math.max(0, i - 1) / (CORD_PTS - 1);
        const u1 = Math.min(CORD_PTS - 1, i + 1) / (CORD_PTS - 1);
        _cA.lerpVectors(hook, end, u0).addScaledVector(cordLag, Math.sin(Math.PI * u0));
        _cA.y -= sag * Math.sin(Math.PI * u0);
        _cB.lerpVectors(hook, end, u1).addScaledVector(cordLag, Math.sin(Math.PI * u1));
        _cB.y -= sag * Math.sin(Math.PI * u1);
        _cT.copy(_cB).sub(_cA).normalize();
        _cN.set(1, 0, 0);
        if (Math.abs(_cT.x) > 0.9) _cN.set(0, 0, 1);
        _cBi.crossVectors(_cT, _cN).normalize();
        _cN.crossVectors(_cBi, _cT).normalize();
        for (let j = 0; j < CORD_SIDES; j++) {
          const a = (j / CORD_SIDES) * Math.PI * 2;
          const cs = Math.cos(a) * r,
            sn = Math.sin(a) * r;
          const o = (i * CORD_SIDES + j) * 3;
          cordPos[o] = _cP.x + _cN.x * cs + _cBi.x * sn;
          cordPos[o + 1] = _cP.y + _cN.y * cs + _cBi.y * sn;
          cordPos[o + 2] = _cP.z + _cN.z * cs + _cBi.z * sn;
        }
      }
      (cordGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      cordGeo.computeVertexNormals();
      cordGeo.computeBoundingSphere();
      cordMat.color.copy(cordColorObj.set(swingCordColorRef.current));
      cordMesh.visible = true;
    };

    const freakOutRig = buildFreakOutRig();
    freakOutRigRef.current = freakOutRig;
    scene.add(freakOutRig.root);
    scene.add(freakOutRig.frame);

    // VÄRLDSGRÄNS's extra sky-cloud layers (see EXTEND_CLOUD_LAYER_* and
    // wrapAxis above) — same geometry as skyClouds (cheap: not duplicated,
    // just referenced by more Mesh objects), each repositioned every frame
    // in animate() to tile around the camera's current altitude. Each gets
    // its own cloned material (cheap — same shader source, so it still
    // shares one compiled GL program) rather than reusing skyCloudMat
    // directly, so each layer's uOpacity can fade in/out independently as
    // it's recycled to a newly-approached altitude band.
    const extendCloudLayers: THREE.Mesh[] = [];
    for (let i = 0; i < EXTEND_CLOUD_LAYER_COUNT; i++) {
      const layerMat = skyCloudMat.clone();
      layerMat.uniforms.uOpacity.value = 0;
      const layer = new THREE.Mesh(skyCloudGeo, layerMat);
      layer.visible = false;
      layer.renderOrder = -1;
      extendCloudLayers.push(layer);
      scene.add(layer);
    }
    extendCloudLayersRef.current = extendCloudLayers;
    extendCloudLayerStateRef.current = extendCloudLayers.map(() => ({
      layerIdx: Number.NaN,
      opacity: 0,
    }));

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(800, 32, 32);
    const skyUniforms = {
      uTop: { value: new THREE.Color(0x88aacc) },
      uBottom: { value: new THREE.Color(0xffddaa) },
      uSunDir: { value: uniforms.uSunDir.value },
      uSunColor: { value: new THREE.Color(0xffe6b0) },
      // Grumlighet (turbidity): once the camera submerges, the "sky" seen
      // through the water column fades into murk instead of staying a crisp
      // gradient — this is what actually makes the fog read as "everywhere
      // underwater" rather than only on the seafloor right below.
      uUnderwater: uniforms.uUnderwater,
      uTurbidity: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a2a3a) },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      // The dome recenters on the camera every frame (see sky.position.copy
      // below) but its geometry is only 800 units in radius — far short of
      // the extend-cloud-layer altitudes VÄRLDSGRÄNS tiles at (hundreds to
      // low thousands of units away once the camera's altitude diverges from
      // a layer's). Without this, the dome's default depthWrite left an
      // opaque depth value at 800 units in every direction, which silently
      // failed the depth test for any transparent cloud fragment drawn
      // farther than that — invisible clouds, not missing ones. A pure
      // background dome should never occlude anything.
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uUnderwater;
        uniform float uTurbidity;
        uniform vec3 uFogColor;
        varying vec3 vDir;
        void main() {
          float t = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uBottom, uTop, smoothstep(0.35, 0.75, t));
          float sd = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sd, 180.0) * 3.0;
          col += uSunColor * pow(sd, 8.0) * 0.15;
          if (uUnderwater > 0.001) {
            float murk = clamp(uUnderwater * (0.25 + uTurbidity * 0.7), 0.0, 1.0);
            col = mix(col, uFogColor, murk);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    // DYGNSTONING: while it's on, the environment skybox is drawn on this
    // camera-following dome (the same setup as the procedural sky dome
    // above) instead of as scene.background, because three.js has no way
    // to color-tint a texture background — this samples the panorama the
    // same way and multiplies in the time-of-day tint. DYGNSBYTE uses it
    // too, to cross-fade the day and night skyboxes at dawn and dusk.
    const envDomeUniforms = {
      uEnvTex: { value: whiteTex as THREE.Texture },
      uRotY: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uEnvTexNight: { value: whiteTex as THREE.Texture },
      uNightMix: { value: 0 },
      uRotYNight: { value: 0 },
      uTintNight: { value: new THREE.Color(1, 1, 1) },
      // SOLTONING: sunrise/sunset glow toward the sun (0 = off).
      uSunTint: { value: 0 },
      uSunTintColor: uniforms.uEnvSunTintColor,
      uSunTintSpread: uniforms.uEnvSunTintSpread,
      uSunDir: { value: uniforms.uSunDir.value },
      uSunColor: { value: uniforms.uSunColor.value },
      // SOL I HIMLEN: the sun drawn into the skybox (0 = off), its angular
      // radius (radians) and halo strength.
      uSunDisc: { value: 0 },
      uSunDiscRadius: { value: 0.02 },
      uSunDiscGlow: { value: 0.6 },
      uSnowCover: { value: 0 },
      // Filled in once snowCover exists below (shared with its materials).
      uSnowLight: { value: new THREE.Color(1, 1, 1) },
      uSnowGray: { value: 0 },
      uUnderwater: uniforms.uUnderwater,
      uTurbidity: skyUniforms.uTurbidity,
      uFogColor: skyUniforms.uFogColor,
    };
    const envDomeMat = new THREE.ShaderMaterial({
      uniforms: envDomeUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        ${ENV_PANO_UNIFORMS_GLSL}
        ${ENV_PANO_SHADE_GLSL}
        varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(envPanoShade(normalize(vDir), 0.0, 1.0), 1.0);
        }
      `,
    });
    const envDome = new THREE.Mesh(skyGeo, envDomeMat);
    envDome.visible = false;
    scene.add(envDome);

    // The apps (src/apps/*): every registered app's runtime is created here,
    // in manifest order, and run each frame by `apps.frame()` below. The
    // handles are for what is more than a plain frame(): values read back
    // into the ocean shader and hooks into the physics step.
    const apps = new AppHost(appRegistry, { scene }, appFlags);
    const aurora = apps.runtime(auroraApp);
    const wind = apps.runtime(windApp);
    const airResistanceRt = apps.runtime(airResistanceApp);
    // SPELARE V2 ships everywhere; native builds only lack its astral body.
    const playerV2Rt = apps.runtime(playerV2App);
    const cameraViewsRt = apps.runtime(cameraViewsApp);
    const backdrop3dRt = apps.runtime(backdrop3dApp);
    const openDrift = apps.runtime(openDriftApp);
    const streamifyRt = apps.runtime(streamifyApp);
    streamifyRtRef.current = streamifyRt;
    // STRÖMMAR: the scene whirlpool the ocean shader draws this frame, and
    // the same funnel as a height correction for everything that rides the
    // surface (camera buoyancy, bobbing scenes). Mirrors the shader's local
    // vortex block, so the camera sits on the water it sees.
    const sceneWp = { cx: 0, cz: 0, opening: 14, blend: 0 };
    // KORSVÅG buoyancy smoothing state (eased phase gap at the bather).
    const crossSeaHeave = new CrossSeaHeave();
    const sceneWhirlpoolY = (y: number, x: number, z: number, t: number) => {
      if (sceneWp.blend <= 0.001) return y;
      const r = Math.hypot(x - sceneWp.cx, z - sceneWp.cz);
      const op = Math.max(1, sceneWp.opening);
      const mask = sceneWp.blend * (1 - smoothstep(op * 2.5, op * 5, r));
      if (mask <= 0.001) return y;
      const wy = whirlpoolSurfaceHeight(
        x - sceneWp.cx,
        z - sceneWp.cz,
        t,
        ampRef.current,
        regularPeriodRef.current,
        op,
        freqRef.current,
        tornadoDirectionRef.current === "ccw" ? -1 : 1,
        tornadoCenterDepthRef.current,
      );
      return y + (wy - y) * mask;
    };
    const roamingRt = apps.runtime(roamingApp);
    const gamepadRt = apps.runtime(gamepadApp);
    let gamepadWasConnected = false;
    const underwaterFog = apps.runtime(underwaterFogApp);
    const thereminRt = apps.runtime(thereminApp);
    // VÅGKURVA: the runtime keeps the curve's lookup table and eased mix;
    // waveHeight() reads them through waveShapeState, the shader through
    // uShapeLut/uShapeMix (uploaded below whenever the table changes).
    const waveShapeRt = apps.runtime(waveShapeApp);
    waveShapeState.sample = (theta) => waveShapeRt.sample(theta);
    let waveShapeUploaded = -1;
    const neon = apps.runtime(neonApp);
    const snow = apps.runtime(snowApp);
    const clouds3dFx = apps.runtime(clouds3dApp);
    const torusRingsFx = apps.runtime(torusRingsApp);
    torusRingsFx.configure(initial, initial.lowGraphicsMode);
    torusRingsFxRef.current = torusRingsFx;
    const skyPuffsFx = apps.runtime(skyPuffsApp);
    skyPuffsFx.scatterAround(posRef.current.x, posRef.current.z);
    const fireworks = apps.runtime(fireworksApp);
    neon.setResolution(mount.clientWidth, mount.clientHeight);
    // Each app's current settings slice, by app id.
    const appSettingsRefs: Record<string, { current: object }> = {
      aurora: auroraSettingsRef,
      "underwater-fog": underwaterFogSettingsRef,
      "wave-shape": waveShapeSettingsRef,
      neon: neonSettingsRef,
      snow: snowSettingsRef,
      rain: rainSettingsRef,
      fireworks: fireworksSettingsRef,
      confetti: confettiSettingsRef,
      hood: hoodSettingsRef,
      "player-v2": playerV2SettingsRef,
      "camera-views": cameraViewsSettingsRef,
      voice: voiceSettingsRef,
      streamify: streamifySettingsRef,
      "backdrop-3d": backdrop3dSettingsRef,
      "whirlpool-clear": whirlpoolClearSettingsRef,
      theremin: thereminSettingsRef,
      synth: synthSettingsRef,
      chords: chordsSettingsRef,
      hum: humSettingsRef,
      bodymin: bodyminSettingsRef,
    };
    const appSettings = (id: string) => appSettingsRefs[id]?.current;

    // BÄTTRE LJUS: image-based lighting for glTF materials. scene.environment
    // is a PMREM of the environment skybox when one is active, otherwise of
    // the procedural sky dome (sun disc included — that's what puts real sun
    // highlights on glossy models), re-baked as TIMEOFDAY moves. iblScene
    // holds a second mesh sharing the dome's geometry/material, since a
    // mesh can only have one parent.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const iblScene = new THREE.Scene();
    iblScene.add(new THREE.Mesh(skyGeo, skyMat));
    let iblTarget: THREE.WebGLRenderTarget | null = null;
    let iblSource: THREE.Texture | "sky" | null = null;
    let iblTod = -1;

    // SKUGGOR shadow-camera fit, cached per loaded model (see animate()).
    let shadowFitModel: THREE.Object3D | null = null;
    let shadowFitRev = -1;
    const shadowSphere = new THREE.Sphere();

    // SNÖTÄCKE (apps/snow) also whitens the backdrop dome.
    const snowCover = snow.cover;
    envDomeUniforms.uSnowLight = snowCover.uLight;
    // 3D-BAKGRUND shades its objects with the dome's own uniforms.
    backdrop3dRt.shareEnvUniforms(envDomeUniforms);
    const envTint = new THREE.Color(1, 1, 1);
    const envTintScratch = new THREE.Color();
    const envTintNight = new THREE.Color(1, 1, 1);
    const envTintMixed = new THREE.Color(1, 1, 1);
    // Each skybox's panorama rotation (its manifest's rotationY), stamped on
    // the texture by the skybox loader.
    const envRotOf = (tex: THREE.Texture) =>
      ((tex.userData.envRotY as number | undefined) ?? 0) +
      (getSkyLook().rotationDeg * Math.PI) / 180;
    // HIMMELSLJUS "from the sky" color: a skybox's average horizon/upper-sky
    // colors, sampled once per texture.
    const skyColorsOfTex = (tex: THREE.Texture | null) => {
      if (!tex) return null;
      if (!("skyColors" in tex.userData)) {
        tex.userData.skyColors = sampleSkyColors(tex.image as CanvasImageSource, true);
      }
      return tex.userData.skyColors as ReturnType<typeof sampleSkyColors>;
    };
    // Same for the flat backdrop photo (the <img> rendered just before its
    // SOLTONING overlay), cached per image URL.
    const flatSkyColors = new Map<string, ReturnType<typeof sampleSkyColors>>();
    const skyColorsOfFlatBackdrop = () => {
      const img = backdropSunTintRef.current?.previousElementSibling;
      if (!(img instanceof HTMLImageElement) || !img.complete || !img.naturalWidth) return null;
      if (!flatSkyColors.has(img.src)) flatSkyColors.set(img.src, sampleSkyColors(img, false));
      return flatSkyColors.get(img.src) ?? null;
    };

    // Handle resize
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      neon.setResolution(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      tvManager.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    // Palette for time of day (t: 0..1, 0=night, 0.25=sunrise, 0.5=noon, 0.75=sunset, 1=night)
    // HIMMELSLJUS: `twilight` customizes the sunrise/sunset stops. With a
    // real backdrop showing (neutral), they're replaced by neutral colors,
    // so the water and fog follow the backdrop and only turn warm through
    // SOLTONING (added on top in the render loop, in the same color as the
    // backdrop's shading). The procedural sky keeps its own sunset colors,
    // recolored/scaled by the SOLTONING color and strength.
    type Twilight = {
      neutral: boolean;
      look: SkyLook;
      skyHorizon: [number, number, number] | null;
    };
    const palette = (t: number, twilight?: Twilight) => {
      // sun elevation
      const sunElev = Math.sin(t * Math.PI * 2 - Math.PI / 2); // -1..1..-1
      const sunAz = t * Math.PI * 2;
      const sunDir = new THREE.Vector3(
        Math.cos(sunAz),
        Math.max(sunElev, -0.2),
        Math.sin(sunAz) * 0.5,
      ).normalize();

      // Color stops
      const night = { top: [0.02, 0.03, 0.1], bot: [0.05, 0.08, 0.2], sun: [0.5, 0.6, 0.9] };
      const dawn = { top: [0.35, 0.45, 0.7], bot: [1.0, 0.55, 0.35], sun: [1.0, 0.75, 0.5] };
      const day = { top: [0.4, 0.65, 0.95], bot: [0.75, 0.88, 1.0], sun: [1.0, 0.95, 0.85] };
      const dusk = { top: [0.25, 0.15, 0.4], bot: [1.0, 0.45, 0.3], sun: [1.0, 0.55, 0.35] };
      let tint: [number, number, number] = [1, 1, 1];
      if (twilight) {
        const { look } = twilight;
        const sunNow = t < 0.5 ? dawn.sun : dusk.sun;
        tint = sunTintRgb(look, sunNow, twilight.skyHorizon);
        for (const stop of [dawn, dusk]) {
          if (twilight.neutral) {
            stop.top = [...NEUTRAL_TWILIGHT.top];
            stop.bot = [...NEUTRAL_TWILIGHT.bot];
            continue;
          }
          const s = Math.min(look.tintStrength, 3);
          const bot = look.tintColorMode === "sun" ? stop.bot : tint;
          for (let i = 0; i < 3; i++) {
            stop.top[i] = NEUTRAL_TWILIGHT.top[i] + (stop.top[i] - NEUTRAL_TWILIGHT.top[i]) * s;
            const nb = NEUTRAL_TWILIGHT.bot[i];
            stop.bot[i] = Math.max(0, nb + (bot[i] - nb) * s);
          }
        }
      }

      let a: typeof night, b: typeof night, k: number;
      if (t < 0.25) {
        a = night;
        b = dawn;
        k = t / 0.25;
      } else if (t < 0.5) {
        a = dawn;
        b = day;
        k = (t - 0.25) / 0.25;
      } else if (t < 0.75) {
        a = day;
        b = dusk;
        k = (t - 0.5) / 0.25;
      } else {
        a = dusk;
        b = night;
        k = (t - 0.75) / 0.25;
      }
      const lerp = (x: number[], y: number[], k: number) => [
        x[0] + (y[0] - x[0]) * k,
        x[1] + (y[1] - x[1]) * k,
        x[2] + (y[2] - x[2]) * k,
      ];
      const top = lerp(a.top, b.top, k);
      const bot = lerp(a.bot, b.bot, k);
      const sun = lerp(a.sun, b.sun, k);

      // water tint
      const waterShallow = [top[0] * 0.4 + 0.1, top[1] * 0.5 + 0.15, top[2] * 0.6 + 0.2];
      const waterDeep = [waterShallow[0] * 0.15, waterShallow[1] * 0.2, waterShallow[2] * 0.35];

      return { top, bot, sun, sunDir, waterShallow, waterDeep, tint, neutral: !!twilight?.neutral };
    };

    let raf = 0;
    let lastMs = performance.now();
    let lastCamSaveMs = 0;
    // Throttles renderer.render() (see below) to targetFps (or gogglesFpsCap
    // while SIMGLASÖGON is on) by rendering every Nth rAF tick rather than
    // "has enough wall-clock time passed" — see rafIntervalEstimate below
    // for why.
    let renderTickCount = 0;
    // Sim time owed to the RAYTRACED ripple sim across skipped (fps-capped) ticks.
    let rtPendingDt = 0;
    // A rolling estimate of the display's actual vsync interval (ms), so the
    // render cap can skip a *fixed number of ticks* between renders instead
    // of comparing elapsed wall-clock time against 1000/fpsCap. The wall-
    // clock version reads as juddery even though the underlying motion (camera
    // physics/uniforms update every rAF tick regardless, see below) is
    // perfectly smooth: 1000/fpsCap rarely divides the display's real frame
    // interval evenly (e.g. 25ms at a 40fps cap vs. 16.7ms on a 60Hz panel),
    // so the pattern of frames actually reaching the screen alternates
    // between waiting 1 and 2 vsyncs — an uneven cadence that's exactly what
    // "janky"/stuttery motion looks like, independent of raw performance.
    // Rendering every Nth tick instead — N derived from this estimate —
    // reproduces the cap as an exact, uniform fraction of the display's own
    // refresh, which reads as smooth motion at a reduced rate instead.
    let rafIntervalMsEstimate = 16.67;
    // Re-applied only when resolutionScale actually changes (see animate()
    // below), rather than every frame, since setPixelRatio touches the GL
    // context's drawing-buffer size.
    let lastResolutionScale = resolutionScaleRef.current;
    let waveT = 0;
    // DÖENDE VÅG runs on its own clock (own TEMPO dial), independent of the
    // shared waveT above, so it can be a long, slow swell regardless of how
    // the other wave layers' speed is set.
    let dyingWaveT = 0;
    let swellT = 0;
    const clock = new THREE.Clock();
    const saveCameraPoseNow = () => {
      saveCameraPose({
        x: posRef.current.x,
        z: posRef.current.z,
        y: posRef.current.y,
        yaw: yawRef.current,
        pitch: pitchRef.current,
      });
    };
    window.addEventListener("pagehide", saveCameraPoseNow);
    const animate = () => {
      // LOW GRAPHICS MODE: read once per frame and threaded through every
      // texture/live-noise/extra-shading gate below (see lowGraphicsMode's
      // doc comment in settingsShared.ts for the full list it covers).
      const lowEnd = lowGraphicsModeRef.current;
      // resolutionScale multiplies the renderer's pixel ratio to trade
      // sharpness for GPU load — only touch the renderer when the setting
      // actually changed.
      if (resolutionScaleRef.current !== lastResolutionScale) {
        lastResolutionScale = resolutionScaleRef.current;
        const pixelRatio = Math.min(window.devicePixelRatio, 2) * lastResolutionScale;
        renderer.setPixelRatio(pixelRatio);
        composer.setPixelRatio(pixelRatio);
      }
      // Sync camera lens (FOV / near / far clip) with live settings.
      if (
        camera.fov !== camFovRef.current ||
        camera.near !== camNearRef.current ||
        camera.far !== camFarRef.current
      ) {
        camera.fov = camFovRef.current;
        camera.near = camNearRef.current;
        camera.far = camFarRef.current;
        camera.updateProjectionMatrix();
      }
      // uCamNear/uCamFar feed the seafloor/mid-cloud shader's depth-buffer
      // reconstruction for uTurbidity — keep them in lockstep with the
      // camera's own (user-adjustable) clip planes.
      floorUniforms.uCamNear.value = camera.near;
      floorUniforms.uCamFar.value = camera.far;
      midCloudUniforms.uCamNear.value = camera.near;
      midCloudUniforms.uCamFar.value = camera.far;
      const now = performance.now();
      const rawTickMs = now - lastMs;
      const dt = Math.min(rawTickMs / 1000, 0.1);
      lastMs = now;
      // Feed the render-cap's vsync-interval estimate (see
      // rafIntervalMsEstimate above) — only from ticks that look like a
      // real, undropped vsync (a wide plausible refresh-rate range), so a
      // one-off stall or a backgrounded tab's throttled rAF doesn't drag the
      // estimate away from the display's actual cadence.
      if (rawTickMs > 4 && rawTickMs < 40) {
        rafIntervalMsEstimate += (rawTickMs - rafIntervalMsEstimate) * 0.1;
      }
      // Edit mode freezes wave time and camera bob/drift/walk (physDt below)
      // but leaves the LOOK stick's yaw/pitch (which still uses dt directly)
      // free, so the view can still be reoriented while editing.
      const physDt = editModeRef.current ? 0 : dt;

      // GAMEPAD (apps/gamepad): a connected pad adds its sticks to the HUD's
      // own NAV / LOOK / HÖJD values (left stick + D-pad = NAV, right stick =
      // LOOK, triggers = HÖJD), so every mode that reads those sticks below
      // just works. Button actions fire once per press. With no pad (or the
      // app off) nothing here touches the sticks.
      {
        const pad = gamepadRt.poll(gamepadSettingsRef.current, apps.isOn("gamepad"));
        if (pad.connected || gamepadWasConnected) {
          const hud = hudSticksRef.current;
          stickRef.current = { x: hud.stick.x + pad.move.x, y: hud.stick.y + pad.move.y };
          rotStickRef.current = { x: hud.rotStick.x + pad.look.x, y: hud.rotStick.y + pad.look.y };
          vertStickRef.current = {
            x: hud.vertStick.x,
            y: Math.max(-1, Math.min(1, hud.vertStick.y + pad.rise)),
          };
        }
        gamepadWasConnected = pad.connected;
        for (const a of pad.pressed) {
          if (a === "recenterLook") pitchRef.current = 0;
          else gamepadActionsRef.current(a);
        }
      }

      // ROAMING → MOVEMENT WAVES (apps/roaming/moveCurve.ts): the faster you
      // move, the higher and faster the waves, by last step's multipliers
      // (1 and 1 while it is off). The phase is accumulated, so changing
      // the speed never jumps the waves.
      ampRef.current = waveAmpBaseRef.current * roamingRt.waveMul.amp;
      speedRef.current = waveSpeedBaseRef.current * roamingRt.waveMul.tempo;
      freqRef.current = effectiveWaveFreq(
        waveFreqBaseRef.current,
        waveTravelBaseRef.current * roamingRt.waveMul.travel,
      );
      waveT += physDt * speedRef.current;
      const t = waveT;
      dyingWaveT += physDt * dyingSpeedRef.current;
      swellT += physDt * swellSpeedRef.current;
      uniforms.uTime.value = t;
      uniforms.uAmp.value = ampRef.current;
      uniforms.uDyingTime.value = dyingWaveT;
      uniforms.uDyingAmp.value = dyingAmpRef.current;
      uniforms.uSwellTime.value = swellT;
      uniforms.uSwellAmp.value = swellAmpRef.current;
      uniforms.uQuality.value +=
        ((waveHighQualityRef.current && !lowEnd ? 1 : 0) - uniforms.uQuality.value) *
        Math.min(1, dt * 4);
      uniforms.uRegular.value +=
        ((regularRef.current ? 1 : 0) - uniforms.uRegular.value) * Math.min(1, dt * 4);
      uniforms.uFft.value +=
        ((realisticRef.current ? 1 : 0) - uniforms.uFft.value) * Math.min(1, dt * 4);
      uniforms.uDying.value +=
        ((dyingRef.current ? 1 : 0) - uniforms.uDying.value) * Math.min(1, dt * 4);
      uniforms.uStanding.value +=
        ((standingRef.current ? 1 : 0) - uniforms.uStanding.value) * Math.min(1, dt * 4);
      uniforms.uSlosh.value +=
        ((sloshRef.current && !standingRef.current ? 1 : 0) - uniforms.uSlosh.value) *
        Math.min(1, dt * 4);
      uniforms.uCross.value +=
        ((regularCrossRef.current ? 1 : 0) - uniforms.uCross.value) * Math.min(1, dt * 4);
      uniforms.uPeriod.value +=
        (regularPeriodRef.current - uniforms.uPeriod.value) * Math.min(1, dt * 4);
      uniforms.uFreq.value += (freqRef.current - uniforms.uFreq.value) * Math.min(1, dt * 4);
      uniforms.uPeak.value += (wavePeakRef.current - uniforms.uPeak.value) * Math.min(1, dt * 4);
      waveShapeState.mix = waveShapeRt.mix;
      uniforms.uShapeMix.value = waveShapeRt.mix;
      if (waveShapeUploaded !== waveShapeRt.version) {
        waveShapeUploaded = waveShapeRt.version;
        const lut = waveShapeRt.lut;
        uniforms.uShapeLut.value.forEach((v, i) =>
          v.set(lut[i * 4], lut[i * 4 + 1], lut[i * 4 + 2], lut[i * 4 + 3]),
        );
      }
      uniforms.uSkew.value += (heaveSkewRef.current - uniforms.uSkew.value) * Math.min(1, dt * 4);
      // Wave direction stored in degrees; smoothly interpolate the shortest
      // angular path so wrapping around 360° doesn't spin the ocean.
      // VIND (apps/wind): update the live wind first; VÅGRIKTNING steers the
      // waves toward where it blows.
      // An app switched off in APPS behaves as if every dial were off.
      const indoorsNow = isInsideIndoorArea(camera.position, indoorAreasRef.current);
      const windS =
        apps.isOn("wind") && !indoorsNow
          ? windSettingsRef.current
          : windOff(windSettingsRef.current);
      wind.update(dt, windS);
      uniforms.uDir.value = wind.waveDirection(dt, waveDirRef.current, uniforms.uDir.value, windS);
      // STRÖMMAR: the waves run the way the nearby stream flows.
      uniforms.uDir.value = streamifyRt.waveDirection(
        dt,
        posRef.current.x,
        posRef.current.z,
        uniforms.uDir.value,
        streamifySettingsRef.current,
      );

      // Graceful TORNADO spin-up/spin-down: two continuous blends (0 = fully
      // out, 1 = fully in), each eased toward whichever state is actually
      // active at a slow enough rate (~1.4s time constant) to read as
      // gradually working up to full speed rather than popping in — and,
      // symmetrically, winding back down rather than cutting out the moment
      // TORNADO is toggled off or cameraMode switches away.
      // tornadoBlendRef drives the camera's own orbit, shared by float
      // (swimming — the WHIRLPOOL/VIRVEL feel), swing and noclip/watercraft
      // alike (see the camMode branch below); vortexBlendRef drives the real
      // water whirlpool visual (uVortex below), which only ever applies
      // while floating, swinging or bodyflying — flying never shows it.
      const tornadoApplicableMode =
        cameraModeRef.current === "float" ||
        cameraModeRef.current === "swing" ||
        cameraModeRef.current === "noclip" ||
        cameraModeRef.current === "watercraft" ||
        cameraModeRef.current === "bodyflight";
      const tornadoTarget = tornadoOnRef.current && tornadoApplicableMode ? 1 : 0;
      tornadoBlendRef.current += (tornadoTarget - tornadoBlendRef.current) * Math.min(1, dt * 0.7);
      if (tornadoBlendRef.current < 0.0008) tornadoBlendRef.current = 0;
      else if (tornadoBlendRef.current > 0.9992) tornadoBlendRef.current = 1;
      const vortexTarget =
        tornadoOnRef.current &&
        (cameraModeRef.current === "float" ||
          cameraModeRef.current === "swing" ||
          cameraModeRef.current === "bodyflight")
          ? 1
          : 0;
      vortexBlendRef.current += (vortexTarget - vortexBlendRef.current) * Math.min(1, dt * 0.7);
      if (vortexBlendRef.current < 0.0008) vortexBlendRef.current = 0;
      else if (vortexBlendRef.current > 0.9992) vortexBlendRef.current = 1;
      uniforms.uVortex.value = vortexBlendRef.current;
      uniforms.uVortexOpening.value +=
        (tornadoOpeningRef.current - uniforms.uVortexOpening.value) * Math.min(1, dt * 4);
      uniforms.uVortexCenter.value.set(posRef.current.x, posRef.current.z);
      uniforms.uVortexSpin.value = tornadoDirectionRef.current === "ccw" ? -1 : 1;
      uniforms.uVortexDepth.value = Math.max(0, tornadoCenterDepthRef.current);
      {
        // STRÖMMAR: the scene's whirlpool near the player, in every mode.
        const wp = streamifyRt.visual(
          posRef.current.x,
          posRef.current.z,
          streamifySettingsRef.current,
        );
        sceneWp.blend = wp ? wp.blend : 0;
        if (wp) {
          sceneWp.cx = wp.cx;
          sceneWp.cz = wp.cz;
          sceneWp.opening = wp.opening;
        }
        uniforms.uSceneWhirlpool.value.set(sceneWp.cx, sceneWp.cz, sceneWp.opening, sceneWp.blend);
      }

      // HIMMELSLJUS (lib/skyLook.ts): SOLTONING color/strength/timing/
      // spread, skybox rotation, sun disc and scene light levels.
      const look = getSkyLook();
      const flatBackdropShown = backdropSunTintRef.current !== null;
      const skyboxShown = envActiveRef.current && envTextureRef.current !== null;
      let skyHorizon: [number, number, number] | null = null;
      if (look.tintColorMode === "sky") {
        if (skyboxShown) {
          const dayC = skyColorsOfTex(envTextureRef.current);
          const nightTex = envNightTextureRef.current;
          const nightC = nightTex ? skyColorsOfTex(nightTex) : null;
          const nm = nightC ? nightBackdropMix(todRef.current) : 0;
          if (dayC) {
            skyHorizon = [0, 1, 2].map(
              (i) => dayC.horizon[i] + ((nightC?.horizon[i] ?? 0) - dayC.horizon[i]) * nm,
            ) as [number, number, number];
          }
        } else if (flatBackdropShown) {
          skyHorizon = skyColorsOfFlatBackdrop()?.horizon ?? null;
        }
      }
      const p = palette(todRef.current, {
        neutral: skyboxShown || flatBackdropShown,
        look,
        skyHorizon,
      });
      // SOLTONING: how much sunrise/sunset colors the backdrop right now.
      const sunTint = envSunTintOnRef.current
        ? goldenHourAmount(todRef.current, look.tintWidth) * 0.85 * look.tintStrength
        : 0;
      uniforms.uEnvSunTintColor.value.setRGB(p.tint[0], p.tint[1], p.tint[2]);
      uniforms.uEnvSunTintSpread.value = look.tintSpread;
      if (p.neutral && sunTint > 0.001) {
        // The water's own sky reflection and the fog take on the same
        // shading as the backdrop — the horizon most, the sky above less,
        // all of it evenly at full spread.
        const kb = Math.min(1, sunTint * (0.6 + 0.4 * look.tintSpread));
        const kt = Math.min(1, sunTint * (0.25 + 0.75 * look.tintSpread));
        for (let i = 0; i < 3; i++) {
          p.bot[i] *= 1 + (p.tint[i] - 1) * kb;
          p.top[i] *= 1 + (p.tint[i] - 1) * kt;
        }
      }
      // Keep the real scene lights (see their creation above) in sync with
      // the same sun direction/color driving the water and sky shaders, so
      // glTF-model materials are lit consistently with the rest of the
      // scene instead of going flat black. Sun intensity fades toward the
      // hemisphere light's fill as it sets, rather than to zero, so
      // nighttime models stay dimly visible instead of vanishing.
      sunLight.position.copy(p.sunDir).multiplyScalar(100);
      sunLight.color.setRGB(p.sun[0], p.sun[1], p.sun[2]);
      // Lit .glb scenes: three.js lights are physically scaled (no π in the
      // irradiance any more), so a full sun needs ~π to show a texture at
      // its own brightness — the old 2.2·elevation left sunlit textures
      // dull. Ramps in around sunrise/sunset; 0.15 of moonlight at night.
      sunLight.intensity =
        (Math.PI * 0.95 * THREE.MathUtils.smoothstep(p.sunDir.y, -0.05, 0.15) + 0.15) *
        look.sceneSunLight;
      // Sky fill: BÄTTRE LJUS's image-based light does most of it when on;
      // without it (or in LOW GRAPHICS MODE) the hemisphere light is the
      // only thing lighting faces turned away from the sun, so it's scaled
      // up the same way.
      hemiLight.intensity =
        0.6 * look.sceneSkyLight * (betterLightingOnRef.current && !lowEnd ? 1 : Math.PI);
      hemiLight.color.setRGB(p.top[0], p.top[1], p.top[2]);
      hemiLight.groundColor.setRGB(p.bot[0] * 0.4, p.bot[1] * 0.4, p.bot[2] * 0.4);
      uniforms.uSunDir.value.copy(p.sunDir);
      uniforms.uSkyColor.value.setRGB(p.top[0], p.top[1], p.top[2]);
      uniforms.uHorizonColor.value.setRGB(p.bot[0], p.bot[1], p.bot[2]);
      uniforms.uSunColor.value.setRGB(p.sun[0], p.sun[1], p.sun[2]);
      uniforms.uWaterShallow.value.setRGB(p.waterShallow[0], p.waterShallow[1], p.waterShallow[2]);
      uniforms.uWaterDeep.value.setRGB(p.waterDeep[0], p.waterDeep[1], p.waterDeep[2]);
      uniforms.uFogColor.value.setRGB(p.bot[0], p.bot[1], p.bot[2]);
      skyUniforms.uTop.value.copy(uniforms.uSkyColor.value);
      skyUniforms.uBottom.value.copy(uniforms.uHorizonColor.value);
      skyUniforms.uSunColor.value.copy(uniforms.uSunColor.value);
      (scene.fog as THREE.FogExp2).color.copy(uniforms.uFogColor.value);

      // SKUGGOR: fit the sun's orthographic shadow camera around the loaded
      // scene (or, for scenes too big for one 2048² map to stay sharp,
      // around the camera), and fade the shadow out as the sun sets rather
      // than casting long black streaks from below the horizon. Off (or in
      // LOW GRAPHICS MODE) the shadow pass is skipped entirely.
      {
        const model = modelRef.current;
        const shadowsActive = shadowsOnRef.current && !lowEnd && model !== null;
        renderer.shadowMap.enabled = shadowsActive;
        sunLight.castShadow = shadowsActive;
        if (shadowsActive) {
          if (shadowFitModel !== model || shadowFitRev !== sceneTransformRevRef.current) {
            new THREE.Box3().setFromObject(model).getBoundingSphere(shadowSphere);
            shadowFitModel = model;
            shadowFitRev = sceneTransformRevRef.current;
          }
          const fitsModel = shadowSphere.radius * 1.1 <= SHADOW_MAX_HALF_SIZE;
          const half = fitsModel ? shadowSphere.radius * 1.1 : SHADOW_MAX_HALF_SIZE;
          const center = fitsModel ? shadowSphere.center : camera.position;
          const shadowCam = sunLight.shadow.camera;
          shadowCam.left = -half;
          shadowCam.right = half;
          shadowCam.top = half;
          shadowCam.bottom = -half;
          shadowCam.near = 0.5;
          shadowCam.far = half * 4;
          shadowCam.updateProjectionMatrix();
          sunLight.target.position.copy(center);
          sunLight.position.copy(center).addScaledVector(p.sunDir, half * 2);
          sunLight.shadow.intensity = THREE.MathUtils.smoothstep(p.sunDir.y, 0.0, 0.15);
        } else {
          sunLight.target.position.set(0, 0, 0);
        }
      }

      // DYGNSTONING: how TIMEOFDAY tints the environment skybox — shared by
      // the env dome, the water's skybox reflection and the IBL intensity.
      // DYGNSBYTE: with a night skybox loaded too, nightMix cross-fades from
      // the day one to it as the sun sets; envTex is whichever dominates,
      // for the places that can only show one (scene.background, IBL).
      const envDayTex = envActiveRef.current ? envTextureRef.current : null;
      const envNightTex = envDayTex ? envNightTextureRef.current : null;
      const nightMix = envNightTex ? nightBackdropMix(todRef.current) : 0;
      const envTex = envNightTex && nightMix >= 0.5 ? envNightTex : envDayTex;
      const envBlending = envNightTex !== null && nightMix > 0.001 && nightMix < 0.999;
      const envTintOn = envDaylightTintOnRef.current && envTex !== null;
      if (envTintOn) {
        relativeDaylightTint(
          p,
          palette(envRefTodRef.current),
          envDaylightTintStrengthRef.current,
          envTint,
          envTintScratch,
        );
        if (envNightTex) {
          relativeDaylightTint(
            p,
            palette(envNightRefTodRef.current),
            envDaylightTintStrengthRef.current,
            envTintNight,
            envTintScratch,
          );
        } else {
          envTintNight.copy(envTint);
        }
      } else {
        envTint.setRGB(1, 1, 1);
        envTintNight.setRGB(1, 1, 1);
      }
      envTintMixed.copy(envTint).lerp(envTintNight, nightMix);
      envDomeUniforms.uSunTint.value = sunTint;
      uniforms.uEnvSunTint.value = envTex ? sunTint : 0;
      {
        const el = backdropSunTintRef.current;
        if (el) {
          const op = sunTint.toFixed(3);
          if (el.style.opacity !== op) el.style.opacity = op;
          if (sunTint > 0.001) {
            const c = p.tint.map((v) => Math.round(v * 255)).join(",");
            const sp = look.tintSpread;
            const mid = (0.55 + 0.45 * sp).toFixed(2);
            const top = (0.15 + 0.85 * sp).toFixed(2);
            const bg = `linear-gradient(to top, rgb(${c}) 0%, rgba(${c},${mid}) 45%, rgba(${c},${top}) 100%)`;
            if (el.dataset.bg !== bg) {
              el.dataset.bg = bg;
              el.style.background = bg;
            }
          }
        }
      }
      // SNÖTÄCKE settles over a few seconds (SnowCover.update eases it); the
      // backdrop needs the env dome to be whitened at all.
      snow.updateCover(
        dt,
        nightBackdropMix(todRef.current),
        apps.isOn("snow")
          ? snowSettingsRef.current
          : { ...snowSettingsRef.current, snowCoverOn: false },
      );
      envDomeUniforms.uSnowCover.value = snowCover.cover;
      envDomeUniforms.uSnowGray.value = snowSettingsRef.current.snowGrayBackdropOn ? 1 : 0;
      envDomeUniforms.uSunDisc.value = look.sunDiscOn ? 1 : 0;
      envDomeUniforms.uSunDiscRadius.value = ((look.sunDiscSize / 2) * Math.PI) / 180;
      envDomeUniforms.uSunDiscGlow.value = look.sunDiscGlow;
      // 3D-BAKGRUND: the skybox's objects stand in front of the dome as 3D
      // shapes, so the dome shows its "clean plate" copies of the skyboxes
      // (sky painted in where the objects stood) once they're ready.
      const backdrop3dSettings = apps.isOn("backdrop-3d")
        ? backdrop3dSettingsRef.current
        : { ...backdrop3dSettingsRef.current, backdrop3dOn: false };
      const backdrop3dTex = backdrop3dRt.sync(
        envDayTex,
        envNightTex,
        envDayTex ? envRotOf(envDayTex) : 0,
        envNightTex ? envRotOf(envNightTex) : 0,
        backdrop3dSettings,
      );
      const useEnvDome =
        envTex !== null &&
        (envTintOn ||
          envBlending ||
          sunTint > 0.001 ||
          snowCover.cover > 0.001 ||
          look.sunDiscOn ||
          backdrop3dRt.wantsDome(envDayTex, backdrop3dSettings));
      envDome.visible = useEnvDome;
      if (useEnvDome && envDayTex) {
        envDomeUniforms.uEnvTex.value = backdrop3dTex.day ?? envDayTex;
        envDomeUniforms.uRotY.value = envRotOf(envDayTex);
        envDomeUniforms.uTint.value.copy(envTint);
        envDomeUniforms.uEnvTexNight.value = backdrop3dTex.night ?? envNightTex ?? whiteTex;
        envDomeUniforms.uNightMix.value = nightMix;
        envDomeUniforms.uRotYNight.value = envNightTex ? envRotOf(envNightTex) : 0;
        envDomeUniforms.uTintNight.value.copy(envTintNight);
        if (scene.background) scene.background = null;
      } else if (envTex) {
        if (scene.background !== envTex) scene.background = envTex;
        // Every frame: HIMMELSLJUS's rotation can change at any time.
        scene.backgroundRotation.set(0, envRotOf(envTex), 0);
      }

      // BÄTTRE LJUS: IBL for glTF materials plus the skybox reflected in
      // the water (see uEnvReflMix in the ocean shader).
      const betterLighting = betterLightingOnRef.current && !lowEnd;
      const reflStrength = lightingReflStrengthRef.current;
      if (betterLighting) {
        const wantSource = envTex ?? "sky";
        if (
          iblSource !== wantSource ||
          (wantSource === "sky" && Math.abs(todRef.current - iblTod) > 0.004)
        ) {
          iblTarget?.dispose();
          iblTarget =
            envTex !== null
              ? pmrem.fromEquirectangular(envTex)
              : pmrem.fromScene(iblScene, 0, 0.1, 2000);
          iblSource = wantSource;
          iblTod = todRef.current;
        }
        scene.environment = iblTarget!.texture;
        scene.environmentRotation.set(0, envTex ? envRotOf(envTex) : 0, 0);
        const tintLum = envTintMixed.r * 0.299 + envTintMixed.g * 0.587 + envTintMixed.b * 0.114;
        scene.environmentIntensity = reflStrength * (envTex ? tintLum : 1) * look.sceneSkyLight;
      } else if (scene.environment) {
        scene.environment = null;
        iblTarget?.dispose();
        iblTarget = null;
        iblSource = null;
      }
      const skyboxReflection = surfaceIdRef.current === SKYBOX_SURFACE_ID;
      if (envDayTex) {
        uniforms.uEnvTex.value = envDayTex;
        uniforms.uEnvRotY.value = envRotOf(envDayTex);
        uniforms.uEnvTint.value.copy(envTint);
        uniforms.uEnvTexNight.value = envNightTex ?? whiteTex;
        uniforms.uEnvNightMix.value = nightMix;
        uniforms.uEnvRotYNight.value = envNightTex ? envRotOf(envNightTex) : 0;
        uniforms.uEnvTintNight.value.copy(envTintNight);
      } else if (!envDayTex) {
        // The skybox textures are disposed when the environment is cleared —
        // drop them at once rather than fading out while sampling them.
        uniforms.uEnvTex.value = whiteTex;
        uniforms.uEnvTexNight.value = whiteTex;
        uniforms.uEnvNightMix.value = 0;
        uniforms.uEnvReflMix.value = 0;
      }
      uniforms.uEnvReflMix.value +=
        ((envTex
          ? skyboxReflection
            ? Math.min(1, Math.max(0, reflStrengthRef.current))
            : betterLighting
              ? Math.min(1, 0.85 * reflStrength)
              : 0
          : 0) -
          uniforms.uEnvReflMix.value) *
        Math.min(1, dt * 4);

      // VATTENGLÖD: with "evenings only" the glow follows how far the sun
      // has set — nothing at full daylight, full strength once it's dark.
      {
        const evening = waterGlowEveningOnlyRef.current
          ? THREE.MathUtils.clamp((0.25 - p.sunDir.y) / 0.4, 0, 1)
          : 1;
        const glowTarget = waterGlowOnRef.current ? waterGlowStrengthRef.current * evening : 0;
        uniforms.uGlow.value += (glowTarget - uniforms.uGlow.value) * Math.min(1, dt * 3);
        const glowRgb = hexToRgbNorm(waterGlowColorRef.current);
        uniforms.uGlowColor.value.set(glowRgb[0], glowRgb[1], glowRgb[2]);
      }

      // Water color + optional seafloor. uWaterColor stays the always-on
      // WATER preset tint (unaffected by the color picker). uOverlayColor is
      // fed from the color picker's own hue instead (see WaterColorPicker in
      // SettingsPanel.tsx and hsvToRgb in lib/waterTint.ts) — a real, vivid
      // RGB color, independent of the preset — used only by the optional
      // flat overlay below (uWaterColorAlpha / "COLOR STRENGTH").
      const selectedCustomWaterType =
        customWaterTypesRef.current[waterColorRef.current - WATER_COLORS.length];
      const waterColor = WATER_COLORS[waterColorRef.current] ?? WATER_COLORS[0];
      const waterColorRgb = selectedCustomWaterType
        ? hexToRgbNorm(selectedCustomWaterType.color)
        : waterColor.rgb;
      uniforms.uWaterColor.value.set(waterColorRgb[0], waterColorRgb[1], waterColorRgb[2]);
      const materialTintRgb = hexToRgbNorm(waterMaterialTintColorRef.current);
      uniforms.uSurfaceTintColor.value.x +=
        (materialTintRgb[0] - uniforms.uSurfaceTintColor.value.x) * Math.min(1, dt * 6);
      uniforms.uSurfaceTintColor.value.y +=
        (materialTintRgb[1] - uniforms.uSurfaceTintColor.value.y) * Math.min(1, dt * 6);
      uniforms.uSurfaceTintColor.value.z +=
        (materialTintRgb[2] - uniforms.uSurfaceTintColor.value.z) * Math.min(1, dt * 6);
      uniforms.uSurfaceTintOpacity.value +=
        (waterMaterialTintOpacityRef.current - uniforms.uSurfaceTintOpacity.value) *
        Math.min(1, dt * 6);
      const pickedOverlayColor = hsvToRgb(waterHueRef.current, 1, 1);
      uniforms.uOverlayColor.value.x +=
        (pickedOverlayColor[0] - uniforms.uOverlayColor.value.x) * Math.min(1, dt * 6);
      uniforms.uOverlayColor.value.y +=
        (pickedOverlayColor[1] - uniforms.uOverlayColor.value.y) * Math.min(1, dt * 6);
      uniforms.uOverlayColor.value.z +=
        (pickedOverlayColor[2] - uniforms.uOverlayColor.value.z) * Math.min(1, dt * 6);
      uniforms.uOpacity.value +=
        ((selectedCustomWaterType?.opacity ?? waterOpacityRef.current) - uniforms.uOpacity.value) *
        Math.min(1, dt * 6);
      uniforms.uWaterColorAlpha.value +=
        (waterColorAlphaRef.current - uniforms.uWaterColorAlpha.value) * Math.min(1, dt * 6);
      // An empty waveBgCustomColor means "natural" (plain water shading).
      const waveBgCustom = waveBgCustomColorRef.current;
      uniforms.uWaveBgCustom.value +=
        ((waveBgCustom ? 1 : 0) - uniforms.uWaveBgCustom.value) * Math.min(1, dt * 6);
      const waveBgRgb = waveBgCustom
        ? hexToRgbNorm(waveBgCustom)
        : [
            uniforms.uWaveBgCustomColor.value.x,
            uniforms.uWaveBgCustomColor.value.y,
            uniforms.uWaveBgCustomColor.value.z,
          ];
      uniforms.uWaveBgCustomColor.value.x +=
        (waveBgRgb[0] - uniforms.uWaveBgCustomColor.value.x) * Math.min(1, dt * 6);
      uniforms.uWaveBgCustomColor.value.y +=
        (waveBgRgb[1] - uniforms.uWaveBgCustomColor.value.y) * Math.min(1, dt * 6);
      uniforms.uWaveBgCustomColor.value.z +=
        (waveBgRgb[2] - uniforms.uWaveBgCustomColor.value.z) * Math.min(1, dt * 6);
      uniforms.uWaveBgOpacity.value +=
        (waveBgOpacityRef.current - uniforms.uWaveBgOpacity.value) * Math.min(1, dt * 6);
      // Foam + detail waves (SKUM / DETALJVÅGOR dials). LOW GRAPHICS MODE forces both off.
      uniforms.uFoamAmount.value +=
        ((!lowEnd ? foamAmountRef.current : 0) - uniforms.uFoamAmount.value) * Math.min(1, dt * 6);
      uniforms.uFoamCoverage.value +=
        (foamCoverageRef.current - uniforms.uFoamCoverage.value) * Math.min(1, dt * 6);
      uniforms.uFoamScale.value +=
        (foamScaleRef.current - uniforms.uFoamScale.value) * Math.min(1, dt * 6);
      const foamRgb = hexToRgbNorm(foamColorRef.current);
      uniforms.uFoamColor.value.x +=
        (foamRgb[0] - uniforms.uFoamColor.value.x) * Math.min(1, dt * 6);
      uniforms.uFoamColor.value.y +=
        (foamRgb[1] - uniforms.uFoamColor.value.y) * Math.min(1, dt * 6);
      uniforms.uFoamColor.value.z +=
        (foamRgb[2] - uniforms.uFoamColor.value.z) * Math.min(1, dt * 6);
      uniforms.uDetailWaves.value +=
        ((!lowEnd ? detailWavesRef.current : 0) - uniforms.uDetailWaves.value) *
        Math.min(1, dt * 6);
      uniforms.uDetailScale.value +=
        (detailScaleRef.current - uniforms.uDetailScale.value) * Math.min(1, dt * 6);
      uniforms.uTintSat.value +=
        (waterSatRef.current - uniforms.uTintSat.value) * Math.min(1, dt * 6);
      uniforms.uTintBright.value +=
        (waterBrightRef.current - uniforms.uTintBright.value) * Math.min(1, dt * 6);
      uniforms.uSurfBright.value +=
        (surfBrightRef.current - uniforms.uSurfBright.value) * Math.min(1, dt * 6);
      uniforms.uSurfSat.value +=
        (surfSatRef.current - uniforms.uSurfSat.value) * Math.min(1, dt * 6);
      uniforms.uRefraction.value +=
        ((causticsOnRef.current && !lowEnd ? 1 : 0) - uniforms.uRefraction.value) *
        Math.min(1, dt * 4);
      const bot = BOTTOM_OPTIONS[bottomIdxRef.current] ?? BOTTOM_OPTIONS[0];
      // Sinus-modulerat "havsnivå"-offset. Vi flyttar hela scenen (yta, botten,
      // mellan-moln, kamera) rigidt i Y istället för att modulera bottendjupet
      // eller vågshaderns tid — det håller vågens rytm och form helt orörd.
      // depthSineSpeed (rise/sink TEMPO) and depthSineInterval (cycle length,
      // seconds) both scale the phase's time rate alongside depthSineFreq —
      // same stacked-multiplier pattern VÅGOR uses for TEMPO/FREKVENS/
      // VÅGPERIOD — and depthSinePeak reuses shapedWave() (VÅGOR's SPETS
      // curve) so the rise/sink shape can be sharpened just like a wave crest.
      const depthPhase =
        (t * depthSineSpeedRef.current * depthSineFreqRef.current * Math.PI * 2) /
        Math.max(0.001, depthSineIntervalRef.current);
      const depthWaveFn = depthSineWaveformRef.current === "sawtooth" ? sawtoothWave : shapedWave;
      const depthMod = depthSineOnRef.current
        ? depthWaveFn(depthPhase, depthSinePeakRef.current) * depthSineAmpRef.current
        : 0;
      // LEVEL DRIFT: an unbounded rise/sink layered on top of the bounded
      // DEPTH SINE oscillation above — same idea as noclip's FRITT FALL/
      // OMVÄND STIGNING, but continuously moving the water level itself
      // rather than the camera. depthDriftVelRef eases toward the dial's
      // target rate instead of snapping to it, then depthDriftRef integrates
      // that velocity into a running offset that never resets on its own —
      // 0 just holds the level wherever it last drifted to.
      // DRIFT SINUS swings the NIVÅ DRIFT value itself (see its effect), so
      // the rate here is just the dial's current value.
      depthDriftVelRef.current +=
        (depthDriftSpeedRef.current - depthDriftVelRef.current) * Math.min(1, dt * 2);
      depthDriftRef.current += depthDriftVelRef.current * dt;
      const effectiveDepth = Math.max(0.5, floorDepthRef.current);
      const levelY = depthMod + depthDriftRef.current;
      ocean.position.y = levelY;
      farOcean.position.y = levelY;
      if (bot.rgb) {
        floor.visible = true;
        const botRgb = bot.id === "custom" ? hexToRgbNorm(bottomColorRef.current) : bot.rgb;
        floorUniforms.uColor.value.setRGB(botRgb[0], botRgb[1], botRgb[2]);
        uniforms.uFloorColor.value.setRGB(botRgb[0], botRgb[1], botRgb[2]);
        // The floor stays put in world space (DJUP alone sets its position)
        // instead of riding levelY with the surface — the sea bed shouldn't
        // rise and fall along with the DEPTH SINE tide. The refraction/
        // caustics depth uniforms still need the *real* current gap between
        // the (possibly risen/sunk) surface and the fixed floor, though, so
        // those use floorSurfaceGap rather than the raw DJUP value.
        const floorSurfaceGap = Math.max(0.5, effectiveDepth + levelY);
        uniforms.uFloorDepth.value = floorSurfaceGap;
        floor.position.y = -effectiveDepth;
        floorUniforms.uTime.value = t;
        floorUniforms.uLighting.value = floorLightingAmount(
          uniforms.uSunDir.value.y,
          floorLightingRef.current,
        );
        floorUniforms.uCausticDepth.value = floorSurfaceGap;
        floorUniforms.uCausticAmp.value = ampRef.current;
        floorUniforms.uCausticFreq.value = uniforms.uFreq.value;
        floorUniforms.uCausticsOn.value +=
          ((causticsOnRef.current && !lowEnd ? 1 : 0) - floorUniforms.uCausticsOn.value) *
          Math.min(1, dt * 4);
        // LOW GRAPHICS MODE treats BOTTOM "clouds" as flat (the fbm noise
        // pattern it draws is itself a live-noise effect) — falls back to
        // the same solid uColor every other flat bottom option renders.
        const isClouds = bot.id === "clouds" && !lowEnd;
        // Cloud floor: the plane still sets the refraction path length.
        raytracedWater.uniforms.uRtFloorOn.value = isClouds ? 0.5 : 1;
        raytracedWater.uniforms.uRtFloorTextured.value = floorUniforms.uTextured.value;
        // Cloud mode blends independently of the sand-texture toggle.
        const cloudTarget = isClouds ? 1 : 0;
        floorUniforms.uClouds.value +=
          (cloudTarget - floorUniforms.uClouds.value) * Math.min(1, dt * 4);
        const target = isClouds || lowEnd ? 0 : floorTextureRef.current ? 1 : 0;
        floorUniforms.uTextured.value +=
          (target - floorUniforms.uTextured.value) * Math.min(1, dt * 4);
        // Drift moln-lagret långsamt över tid — nu opt-in via ANIMERA
        // (floorCloudsAnimatedRef); av som standard håller molnlagret still.
        if (floorCloudsAnimatedRef.current) {
          floorUniforms.uCloudScale.value = bottomCloudsScaleRef.current;
          floorUniforms.uCloudScroll.value.x = t * 0.015;
          floorUniforms.uCloudScroll.value.y = t * 0.01;
        }
        // Bara moln-läget behöver alfa-blandning; annars kör floor opakt så att
        // vattenytans egen transparens fungerar som tidigare.
        const wantTransparent = floorUniforms.uClouds.value > 0.5;
        if (floorMat.transparent !== wantTransparent) {
          floorMat.transparent = wantTransparent;
          floorMat.needsUpdate = true;
        }
        floorMat.depthWrite = !wantTransparent;
      } else {
        floor.visible = false;
        raytracedWater.uniforms.uRtFloorOn.value = 0;
      }

      // Mellan-moln (drivande lager mellan botten och yta). LOW GRAPHICS
      // MODE forces this whole live-noise layer off.
      const midCloudsActive = midCloudsOnRef.current && !lowEnd && !indoorsNow;
      if (midCloudsActive) {
        const frac = Math.max(0.05, Math.min(0.95, midCloudsHeightRef.current));
        // frac=0 → precis över botten, frac=1 → nära ytan.
        midClouds.position.y = -effectiveDepth + effectiveDepth * frac + levelY;
        midCloudUniforms.uTime.value = t;
        midCloudUniforms.uCloudScale.value = bottomCloudsScaleRef.current;
        midCloudUniforms.uCloudScroll.value.x = t * 0.04;
        midCloudUniforms.uCloudScroll.value.y = t * 0.025;
      }
      // MOLN TONING: ease opacity toward on/off (cloudFadeSpeedRef, user-
      // adjustable) instead of popping visible/invisible on toggle.
      midCloudFadeRef.current +=
        ((midCloudsActive ? 1 : 0) - midCloudFadeRef.current) *
        Math.min(1, dt * cloudFadeSpeedRef.current);
      midCloudUniforms.uOpacity.value = midCloudFadeRef.current;
      midClouds.visible = midCloudFadeRef.current > 0.003;

      // Himmel-moln (drivande molnlager högt ovanför ytan). Höjden hålls
      // fast i världsrymden (som botten/mellan-moln) istället för relativt
      // kameran, annars skulle molnen aldrig glida förbi. LOW GRAPHICS MODE
      // forces this off too (see skyCloudsTargetOn further below, which
      // actually gates visibility/opacity — this block just needs to stop
      // scrolling the now-invisible layer's uCloudScroll).
      if (skyCloudsOnRef.current && !lowEnd) {
        skyClouds.position.y = skyCloudsAltitudeRef.current + levelY;
        skyCloudUniforms.uTime.value = t;
        skyCloudUniforms.uCloudScale.value = skyCloudsScaleRef.current;
        skyCloudUniforms.uCloudScroll.value.x = t * 0.02;
        skyCloudUniforms.uCloudScroll.value.y = t * 0.013;
      }

      // Dölj/visa vattenytan.
      ocean.visible = !hideWaterRef.current;

      // GUNGA's pendulum angle, computed unconditionally (not just while
      // camMode === "swing") purely from the shared wave clock and GUNGA
      // INTENSITET, so it keeps swinging "in the background" while in
      // another mode — letting the interval-session driver watch it for the
      // bottom-of-the-arc crossing (theta === 0, nearest the water) even
      // during a "float" interval, ahead of switching into "swing".
      const swingIntensityNow = Math.max(0.0001, swingIntensityRef.current);
      // GUNGA BEHÅLL TEMPO: GUNGA HÖJD scales the vertical excursion while
      // the cycle rate stays put, so a taller swing also moves faster. With
      // it on, the rate is scaled by refHeight/height instead, so the
      // camera's actual speed stays where it was when the option was turned
      // on however GUNGA HÖJD is changed afterwards. The phase is integrated,
      // so the rate change never jumps the swing to another point on its arc.
      const swingKeepSpeedScale = swingKeepSpeedRef.current
        ? Math.max(
            0.01,
            Math.min(
              100,
              Math.max(1, swingKeepSpeedRefHeightRef.current) / Math.max(1, swingHeightRef.current),
            ),
          )
        : 1;
      const swingOmegaNow =
        0.55 *
        swingIntensityNow *
        Math.max(0.1, Math.min(5, swingSpeedRef.current)) *
        swingKeepSpeedScale;
      // GUNGA TEMPO per direction: each half of the arc runs at its own
      // pace on top of the shared tempo (forward/back on the main phase,
      // left/right on the side phase). The lift/fall cycle keeps its own
      // unpaced phase so these paces don't change how fast it rises/falls.
      const swingDPhase = swingOmegaNow * physDt * speedRef.current;
      swingLiftPhaseRef.current += swingDPhase;
      swingPhaseRef.current = advanceSwingPhase(
        swingPhaseRef.current,
        swingDPhase,
        swingForwardPaceRef.current,
        swingBackwardPaceRef.current,
      );
      swingSidePhaseRef.current = advanceSwingPhase(
        swingSidePhaseRef.current,
        swingDPhase,
        swingRightPaceRef.current,
        swingLeftPaceRef.current,
      );
      const swingPhaseNow = swingPhaseRef.current;
      const swingLiftPhaseNow = swingLiftPhaseRef.current;
      const swingAmpRadNow = THREE.MathUtils.degToRad(Math.min(75, 40 * swingIntensityNow));
      const swingThetaNow = swingAmpRadNow * Math.sin(swingLiftPhaseNow);
      swingThetaRef.current = swingThetaNow;

      // Apply joystick velocity (game-pad style): stick.y up = forward (-z), x = strafe.
      // STRÖM-spaken lägger till en konstant drivkraft (drift) så kameran bärs
      // med strömmen även när NAV är i vila.
      // I VIRVEL-läge tolkas NAV om: stick.y = närmare/längre bort från
      // virvelns centrum, stick.x = vridriktning kring virveln.
      const camMode = cameraModeRef.current;
      // Computed early (not just before normalSurfaceY below) so the TORNADO
      // CLOUD block further down — which runs before that point in the frame
      // — can also sample the real wave height (see tornadoWaterHeightAt
      // there).
      const dirRad =
        wind.steersWaves || streamifyRt.steersWaves
          ? uniforms.uDir.value
          : (waveDirRef.current * Math.PI) / 180;
      // NAV: m/s at full deflection — 16 with EXTREME, ~25 % (4) without.
      const extremeNow = extremeLimitsRef.current;
      const walkSpeed = limitMax("navSpeed", extremeNow);
      // STRÖM / DRIFT XZ speed (m/s per unit of stick). With EXTREME, full
      // deflection reaches 10× the old 13.2 m/s cap (132 m/s); without it
      // ~25 % of that (33 m/s). Either way on a cubic ramp so small
      // deflections still drift about as gently as before instead of every
      // touch of the pad becoming that much faster.
      const currentTopRatio = limitMax("currentSpeed", extremeNow) / 13.2 - 1;
      const currentSpeedFor = (v: { x: number; z: number }) => {
        const m = Math.min(1, Math.hypot(v.x, v.z));
        return 13.2 * (1 + currentTopRatio * m * m * m);
      };
      const driftSpeed = currentSpeedFor(driftWorldRef.current);
      let camX: number, camZ: number;
      let swingCameraBlend = 1;
      // TORNADO CLOUD: whichever of GUNGA's or NAV/HÖJD's own tornado spin
      // (if any) is active this frame stashes its live center/radius/angle
      // here so the shared funnel-cloud mesh (see tornadoCloudMeshRef setup
      // further down in this effect) can be positioned after camX/camZ/
      // camYRef settle below, without either branch needing to know the
      // mesh exists.
      let tornadoCloudActive = false;
      // FREAK OUT: set further below while the carousel is
      // (even partly) blended in, so the look rotation further down can
      // tilt/turn the view along with the seat (_foQuat).
      let freakOutViewActive = false;
      // FREAK OUT + TORNADO: the ride turns into a chair swing round the
      // whirlpool (see the FREAK OUT block below).
      let freakOutChairSwing = false;
      let tornadoCloudX = 0;
      let tornadoCloudY = 0;
      let tornadoCloudZ = 0;
      let tornadoCloudRadius = 40;
      let tornadoCloudHeight = 40 * TORNADO_CLOUD_HEIGHT_SCALE;
      let tornadoCloudAngle = 0;
      // Real ocean height at (x, z) right now — used below by the swing and
      // noclip/watercraft branches to pin the TORNADO CLOUD's tip to the
      // actual water surface at its own xz spot, instead of the camera's/
      // swing's own altitude (a tornado should look rooted in the water, not
      // bob around with wherever the camera happens to be).
      const tornadoWaterHeightAt = (x: number, z: number) =>
        waveHeight(
          x,
          z,
          t,
          ampRef.current,
          regularRef.current,
          regularCrossRef.current,
          regularPeriodRef.current,
          wavePeakRef.current,
          dirRad,
          realisticRef.current,
          fftWaveComponents,
          dyingRef.current,
          dyingWaveComponents,
          dyingAmpRef.current,
          dyingWaveT,
          freqRef.current,
          heaveSkewRef.current,
          standingRef.current,
          sloshRef.current,
          swellAmpRef.current,
          swellT,
        );
      // TORNADO manual radial control + optional TORNADO SEQUENCE — shared by
      // all three tornado-applicable branches below, each of which only
      // differs in how it derives radialVel (NAV + whichever "current" dial
      // that mode has, if any). `radialVel` (m/s, positive = inward) always
      // applies first, so manual NAV/current input keeps working whether or
      // not the sequence is on; the sequence (when on) then drives
      // tornadoLiveRadiusRef/tornadoLiftOffsetRef through its own drag/stay/
      // exit phases on top of that, taking over the baseline each cycle. See
      // the tornadoSequence* Persisted fields' comments in settingsShared.ts
      // for the overall phase design.
      //
      // tornadoLiveRadiusRef is signed rather than clamped to [0, outer]: once
      // manual input drags it past the exact center, it keeps going negative
      // instead of stopping there — the render sites below take its absolute
      // value as the actual orbit distance and add a half-turn (π) to the
      // orbit angle whenever it's negative, so continuing to push "inward"
      // seamlessly carries the camera through the center and back out the
      // opposite side of the orbit, rather than getting stuck at the middle.
      // WHIRLPOOL AUTO RESET: some seconds after the camera reached the
      // center (or was lifted into GUNGA there), reset the cycle smoothly.
      {
        const cyc = whirlpoolCycleRef.current;
        if (
          cyc.phase === "center" &&
          tornadoAutoResetOnRef.current &&
          now - cyc.sinceMs >= Math.max(0, tornadoAutoResetDelayRef.current) * 1000
        ) {
          resetWhirlpoolCycleRef.current();
        }
      }
      const updateTornadoLiveRadius = (radialVel: number) => {
        // RESET WHIRLPOOL: ease back out to the outer radius (on whichever
        // side of the center the camera is), with the sequence held at its
        // start and its lift eased away, then let the cycle run again.
        if (whirlpoolCycleRef.current.phase === "resetting") {
          const exitSpeed = Math.max(0.1, tornadoSequenceExitSpeedRef.current);
          const outer =
            tornadoLiveRadiusRef.current < 0 ? -tornadoRadiusRef.current : tornadoRadiusRef.current;
          tornadoLiveRadiusRef.current = stepToward(
            tornadoLiveRadiusRef.current,
            outer,
            exitSpeed,
            physDt,
          );
          tornadoLiftOffsetRef.current = stepToward(
            tornadoLiftOffsetRef.current,
            0,
            exitSpeed,
            physDt,
          );
          tornadoSeqPhaseRef.current = null;
          if (tornadoLiveRadiusRef.current === outer && tornadoLiftOffsetRef.current === 0) {
            whirlpoolCycleRef.current = { phase: "run", sinceMs: now, lifted: false };
          }
          return;
        }
        // Out to TORNADO RADIUS + TORNADO_DISTANCE_BEYOND_RADIUS, the same
        // limit as the TO CENTER dial, so a distance set past the radius
        // there isn't snapped back to it on the next frame.
        tornadoLiveRadiusRef.current = clampLiveRadius(
          tornadoLiveRadiusRef.current + radialVel * physDt,
          tornadoRadiusRef.current,
        );
        if (!tornadoSequenceOnRef.current) {
          tornadoSeqPhaseRef.current = null;
          tornadoLiftOffsetRef.current = stepToward(
            tornadoLiftOffsetRef.current,
            0,
            Math.max(0.1, tornadoSequenceExitSpeedRef.current),
            physDt,
          );
          return;
        }
        let seq = tornadoSeqPhaseRef.current;
        if (!seq) {
          seq = { phase: "drag", startMs: now, startRadius: tornadoLiveRadiusRef.current };
          tornadoSeqPhaseRef.current = seq;
        }
        const elapsedS = (now - seq.startMs) / 1000;
        const dragSpeed = Math.max(0.1, tornadoSequenceDragSpeedRef.current);
        const exitSpeed = Math.max(0.1, tornadoSequenceExitSpeedRef.current);
        switch (seq.phase) {
          case "drag": {
            tornadoLiveRadiusRef.current = dragTowardCenter(
              tornadoLiveRadiusRef.current,
              dragSpeed,
              physDt,
            );
            if (
              dragFinished(
                tornadoLiveRadiusRef.current,
                elapsedS,
                tornadoSequenceDragDurationRef.current,
              )
            ) {
              tornadoLiveRadiusRef.current = 0;
              seq.phase = "stay";
              seq.startMs = now;
            }
            break;
          }
          case "stay": {
            tornadoLiveRadiusRef.current = 0;
            if (elapsedS >= tornadoSequenceStayDurationRef.current) {
              seq.phase = tornadoSequenceExitModeRef.current === "lift" ? "lift" : "exitOuter";
              seq.startMs = now;
            }
            break;
          }
          case "exitOuter": {
            tornadoLiveRadiusRef.current = stepToward(
              tornadoLiveRadiusRef.current,
              tornadoRadiusRef.current,
              exitSpeed,
              physDt,
            );
            if (tornadoLiveRadiusRef.current >= tornadoRadiusRef.current) {
              seq.phase = "drag";
              seq.startMs = now;
              seq.startRadius = tornadoLiveRadiusRef.current;
            }
            break;
          }
          case "lift": {
            tornadoLiveRadiusRef.current = 0;
            tornadoLiftOffsetRef.current = stepToward(
              tornadoLiftOffsetRef.current,
              tornadoSequenceLiftHeightRef.current,
              exitSpeed,
              physDt,
            );
            if (tornadoLiftOffsetRef.current >= tornadoSequenceLiftHeightRef.current) {
              seq.phase = "pause";
              seq.startMs = now;
            }
            break;
          }
          case "pause": {
            tornadoLiveRadiusRef.current = 0;
            if (elapsedS >= tornadoSequencePauseDurationRef.current) {
              seq.phase = "return";
              seq.startMs = now;
            }
            break;
          }
          case "return": {
            tornadoLiftOffsetRef.current = stepToward(
              tornadoLiftOffsetRef.current,
              0,
              exitSpeed,
              physDt,
            );
            tornadoLiveRadiusRef.current = stepToward(
              tornadoLiveRadiusRef.current,
              seq.startRadius,
              exitSpeed,
              physDt,
            );
            if (
              tornadoLiftOffsetRef.current <= 0 &&
              tornadoLiveRadiusRef.current === seq.startRadius
            ) {
              seq.phase = "drag";
              seq.startMs = now;
              seq.startRadius = tornadoLiveRadiusRef.current;
            }
            break;
          }
        }
      };
      if (camMode === "noclip" || camMode === "watercraft") {
        // Free 3D flight, no wave physics: NAV's y-axis moves along the full
        // view direction (pitch included), so looking up/down while pushing
        // forward climbs or dives — the standard "spectator/noclip" feel.
        // NAV's x-axis still strafes purely horizontally. The dedicated HÖJD
        // stick adds a pure vertical rate on top, for climbing/descending
        // while looking level.
        const yaw = yawRef.current;
        const pitch = pitchRef.current;
        const cosPitch = Math.cos(pitch);
        const fwdX = -Math.sin(yaw) * cosPitch;
        const fwdY = Math.sin(pitch);
        const fwdZ = -Math.cos(yaw) * cosPitch;
        const rightX = Math.cos(yaw),
          rightZ = -Math.sin(yaw);
        const speed = walkSpeed * Math.max(0.1, noclipSpeedRef.current);
        // DRIFT XZ (noclipDriftWorldRef, a sticky world-space dial — same
        // idea as float mode's STRÖM) keeps carrying the camera even with
        // NAV at rest, just like STRÖM does in FRI.
        const driftSpeedNoclip =
          currentSpeedFor(noclipDriftWorldRef.current) * Math.max(0.1, noclipSpeedRef.current);
        const moveX = stickRef.current.x * rightX + stickRef.current.y * fwdX;
        const moveZ = stickRef.current.x * rightZ + stickRef.current.y * fwdZ;
        // FRITT FALL / OMVÄND STIGNING pin the vertical rate to a strong,
        // constant dive/climb, overriding HÖJD (vertStickRef) while active —
        // a quick way to commit to a long, hands-off descent/ascent through
        // VÄRLDSGRÄNS's y extension below instead of holding HÖJD deflected.
        // NOCLIP FALL/RISE SPEED (noclipFallRiseSpeedRef, "throttle") and
        // NOCLIP EASE (noclipVertEaseTimeRef, "grace") are both user-tunable
        // in SETTINGS → KAMERA.
        const fallRiseSpeed =
          noclipFallRiseSpeedRef.current * Math.max(0.1, noclipSpeedRef.current);
        const targetVertRate = noclipFreeFallOnRef.current
          ? -fallRiseSpeed
          : noclipReverseRiseOnRef.current
            ? fallRiseSpeed
            : (stickRef.current.y * fwdY + vertStickRef.current.y) * speed;
        // Ease the applied vertical rate toward its target with a frame-rate-
        // independent exponential (v += (target - v) * (1 - e^(-dt/tau))),
        // instead of snapping straight to it. That's what makes FRITT
        // FALL/OMVÄND STIGNING read as a real accelerating fall/climb rather
        // than an instant terminal velocity, and — the same mechanic doing
        // double duty — makes every transition between them (or back to
        // HÖJD/NAV control, including the auto-alternate cycle above) a
        // graceful glide instead of a jarring snap.
        const vertTau = Math.max(0.02, noclipVertEaseTimeRef.current);
        const vertBlend = 1 - Math.exp(-physDt / vertTau);
        noclipVertVelRef.current += (targetVertRate - noclipVertVelRef.current) * vertBlend;
        posRef.current.x +=
          (moveX * speed + noclipDriftWorldRef.current.x * driftSpeedNoclip) * physDt;
        posRef.current.y += noclipVertVelRef.current * physDt;
        posRef.current.z +=
          (moveZ * speed + noclipDriftWorldRef.current.z * driftSpeedNoclip) * physDt;
        // TORNADO: an optional whirlpool-style circular swirl added on top
        // of the manual flight above, instead of replacing it — posRef.current
        // (still driven by NAV/HÖJD/DRIFT XZ exactly as above) keeps acting
        // as the swirl's own center, so it drifts wherever you actually fly
        // it while the view itself corkscrews around that point. Purely a
        // rendered offset (never written back into posRef.current), so it
        // never feeds back into the drift/physics above. tornadoBlendRef both
        // ramps the spin up from a standstill and scales how far the orbit
        // reaches, so toggling TORNADO on/off eases the swirl in/out instead
        // of popping.
        {
          // Manual radial control: NAV and DRIFT XZ fly the whole swirl
          // (its center) above, and only the TO CENTER dial pulls the orbit
          // in/out — see updateTornadoLiveRadius above.
          if (tornadoOnRef.current) {
            updateTornadoLiveRadius(tornadoRadialSpeedRef.current * speed);
          }
          const tornadoDirSign = tornadoDirectionRef.current === "ccw" ? -1 : 1;
          const tornadoOmega =
            0.35 * tornadoSpeedRef.current * tornadoDirSign * tornadoBlendRef.current;
          tornadoAngleRef.current += tornadoOmega * physDt;
          const ang = tornadoAngleRef.current;
          // Signed, not clamped to >= 0 — see tornadoLiveRadiusRef's own
          // comment above updateTornadoLiveRadius. cos/sin already place a
          // negative radius on the diametrically opposite point of the same
          // line through the center (r*cos(θ) === |r|*cos(θ+π)), so this
          // seamlessly carries the camera through the middle and out the far
          // side instead of needing any extra angle-flip logic here.
          const liveRadius = tornadoLiveRadiusRef.current;
          camX = posRef.current.x + Math.cos(ang) * liveRadius * tornadoBlendRef.current;
          camZ = posRef.current.z + Math.sin(ang) * liveRadius * tornadoBlendRef.current;
          tornadoCloudActive = tornadoBlendRef.current > 0.003;
          tornadoCloudX = posRef.current.x;
          tornadoCloudZ = posRef.current.z;
          tornadoCloudRadius = tornadoRadiusRef.current;
          // Fixed to the real water surface (see tornadoWaterHeightAt above)
          // plus the adjustable Y offset, not to the camera's own altitude —
          // and swingHeight-tall regardless of not actually swinging, per the
          // shared tornadoCloudYOffset/TORNADO settings.
          tornadoCloudHeight = swingHeightRef.current;
          tornadoCloudY =
            tornadoWaterHeightAt(tornadoCloudX, tornadoCloudZ) +
            tornadoCloudYOffsetRef.current +
            tornadoCloudHeight / 2;
          tornadoCloudAngle = ang;
        }
        camYRef.current = posRef.current.y;
        camVYRef.current = 0;
      } else if (camMode === "swing") {
        // Pendulum swinging back and forth high above the water. The
        // horizontal anchor is wherever the camera was last (so entering
        // swing mode never teleports — this doubles as its "custom start
        // position"); GUNGA POSITION Y sets the resting altitude and GUNGA
        // INTENSITET the arc's angular amplitude/speed, while swingYawRef
        // (captured on mode entry) keeps the swing plane perpendicular to
        // the direction you were already facing. GUNGA X scales how far
        // that arc reaches side-to-side (0, the default, keeps it hovering
        // in place) and GUNGA HÖJD is the vertical excursion in meters —
        // independent of both, so it can swing tens of thousands of meters
        // up/down from wherever it rests. Purely multiplicative in
        // intensity (no additive floor) so a near-zero GUNGA INTENSITET
        // truly settles toward a motionless hover instead of bottoming out
        // at a fixed minimum swing; intensity 1 still matches the
        // original tuning (40° arc, omega 0.55).
        //
        // STRÖM (fixed world direction) always carries the anchor along, just
        // like it carries the camera in FRI, and NAV (camera-relative) moves
        // it too. With TORNADO on the anchor is the whirlpool's center, so
        // both sticks move the whole whirlpool; the TO CENTER dial does the
        // in/out radius below.
        //
        // SWING HOOK: with a "-hook" scene object chosen, the anchor eases
        // to the hook's xz instead (NAV/STRÖM no longer move it), the
        // pendulum's arm is the drop from the hook to the resting altitude,
        // and the camera never rises above the hook.
        let swingHookWorld: THREE.Vector3 | null = null;
        {
          const hn = swingHookRef.current;
          const model = modelRef.current;
          const cache = swingHookObjRef.current;
          if (cache.name !== hn || cache.model !== model) {
            cache.name = hn;
            cache.model = model;
            cache.obj = hn && model ? (model.getObjectByName(hn) ?? null) : null;
          }
          if (cache.obj) {
            cache.obj.updateWorldMatrix(true, false);
            cache.obj.getWorldPosition(_swingHookPos);
            swingHookWorld = _swingHookPos;
          }
        }
        if (swingHookWorld) {
          const k = 1 - Math.exp(-physDt / 0.5);
          posRef.current.x += (swingHookWorld.x - posRef.current.x) * k;
          posRef.current.z += (swingHookWorld.z - posRef.current.z) * k;
        } else {
          const yaw = yawRef.current;
          const fwdX = -Math.sin(yaw),
            fwdZ = -Math.cos(yaw);
          const rightX = Math.cos(yaw),
            rightZ = -Math.sin(yaw);
          const walkX = stickRef.current.x * rightX + stickRef.current.y * fwdX;
          const walkZ = stickRef.current.x * rightZ + stickRef.current.y * fwdZ;
          posRef.current.x += (walkX * walkSpeed + driftWorldRef.current.x * driftSpeed) * physDt;
          posRef.current.z += (walkZ * walkSpeed + driftWorldRef.current.z * driftSpeed) * physDt;
        }
        swingCordActiveRef.current = !!swingHookWorld;
        if (swingHookWorld) swingCordHookRef.current.copy(swingHookWorld);
        const theta = swingThetaNow;
        const gungaSwingY =
          swingPositionYRef.current +
          swingHeightRef.current *
            swingYWaveformValue(
              swingYWaveformRef.current,
              theta,
              swingLiftPhaseNow,
              swingAmpRadNow,
            );
        // GUNGA's swing carries the whole FREAK OUT ride and camera, while
        // the ride's own arm swing is layered on top.
        const rawSwingY = swingHookWorld
          ? Math.min(gungaSwingY, swingHookWorld.y - levelY - 0.5)
          : gungaSwingY;

        // TORNADO: crossfades the pendulum arc into a circular orbit around
        // the anchor at swing altitude instead of replacing it outright — a
        // whirlpool in the sky (plus a real one in the water directly below,
        // see uVortex/vortexBlendRef above). Both the pendulum's own offset
        // and the orbit's keep computing every frame; tornadoBlendRef blends
        // between them and ramps the orbit's own angular speed up from a
        // standstill, so toggling TORNADO on/off crossfades smoothly instead
        // of snapping straight from one shape to the other.
        const rightX = Math.cos(swingYawRef.current),
          rightZ = -Math.sin(swingYawRef.current);
        const horizArmLen = Math.max(8, Math.min(60, swingPositionYRef.current * 0.6));
        const armLen = swingHookWorld
          ? Math.max(4, swingHookWorld.y - levelY - swingPositionYRef.current)
          : horizArmLen;
        // XZ PAD: any horizontal direction for the pendulum (pad up =
        // forward of the entry heading, right = sideways), added to the
        // side-to-side GUNGA X swing. Pad length is how far it reaches.
        const sinY = Math.sin(swingYawRef.current),
          cosY = Math.cos(swingYawRef.current);
        const swingPadNow = swingPadRef.current;
        const dirX = rightX * (swingXFactorRef.current + swingPadNow.x) - sinY * swingPadNow.y;
        const dirZ = rightZ * (swingXFactorRef.current + swingPadNow.x) - cosY * swingPadNow.y;
        const sinTheta = Math.sin(theta);
        let pendOffX = sinTheta * armLen * dirX;
        let pendOffZ = sinTheta * armLen * dirZ;
        const swingAngles = swingPendulumAngles(
          swingPhaseNow,
          swingForwardAngleRef.current,
          swingBackwardAngleRef.current,
          swingLeftAngleRef.current,
          swingRightAngleRef.current,
          swingIntensityNow,
          swingSidePhaseRef.current,
        );
        _swingRightAxis.set(rightX, 0, rightZ);
        _swingBackAxis.set(sinY, 0, cosY);
        _swingForwardQuat.setFromAxisAngle(_swingRightAxis, swingAngles.forward);
        _swingSideQuat.setFromAxisAngle(_swingBackAxis, swingAngles.right);
        _swingQuat.copy(_swingSideQuat).multiply(_swingForwardQuat);
        _swingArm.set(0, -armLen, 0).applyQuaternion(_swingQuat);
        pendOffX += _swingArm.x;
        pendOffZ += _swingArm.z;
        // Manual radial control: NAV and STRÖM move the whole anchor here
        // (see above), so only the TO CENTER dial pulls the orbit in/out
        // while TORNADO is on — see updateTornadoLiveRadius above.
        if (tornadoOnRef.current) {
          updateTornadoLiveRadius(tornadoRadialSpeedRef.current * walkSpeed);
        }
        const tornadoDirSign = tornadoDirectionRef.current === "ccw" ? -1 : 1;
        const tornadoOmega =
          0.35 * tornadoSpeedRef.current * tornadoDirSign * tornadoBlendRef.current;
        tornadoAngleRef.current += tornadoOmega * physDt;
        const ang = tornadoAngleRef.current;
        // Signed — see the comment on updateTornadoLiveRadius above.
        const tornadoOffX = Math.cos(ang) * tornadoLiveRadiusRef.current;
        const tornadoOffZ = Math.sin(ang) * tornadoLiveRadiusRef.current;
        const rawOffX = pendOffX + (tornadoOffX - pendOffX) * tornadoBlendRef.current;
        const rawOffZ = pendOffZ + (tornadoOffZ - pendOffZ) * tornadoBlendRef.current;
        tornadoCloudActive = tornadoBlendRef.current > 0.003;
        tornadoCloudX = posRef.current.x;
        tornadoCloudZ = posRef.current.z;
        tornadoCloudRadius = tornadoRadiusRef.current;
        // Fixed to the real water surface (see tornadoWaterHeightAt above)
        // plus the adjustable Y offset, not to the pendulum's own bobbing
        // height (rawSwingY) — a tornado should look rooted in the water,
        // not swing along with the camera.
        tornadoCloudHeight = swingHeightRef.current;
        tornadoCloudY =
          tornadoWaterHeightAt(tornadoCloudX, tornadoCloudZ) +
          tornadoCloudYOffsetRef.current +
          tornadoCloudHeight / 2;
        tornadoCloudAngle = ang;

        // Ease in from wherever the camera actually was the instant swing
        // mode was entered (swingBlendRef, armed in the cameraMode-change
        // effect) instead of snapping straight to the formula's value for
        // whatever the wave clock's phase happens to be.
        let blend = 1;
        const activeBlend = swingBlendRef.current;
        if (activeBlend) {
          const SWING_BLEND_S = 0.6;
          const elapsedS = (now - activeBlend.startMs) / 1000;
          if (elapsedS >= SWING_BLEND_S) {
            swingBlendRef.current = null;
          } else {
            const lin = Math.max(0, elapsedS / SWING_BLEND_S);
            blend = lin * lin * (3 - 2 * lin); // smoothstep
          }
        }
        swingCameraBlend = blend;
        camX = posRef.current.x + (activeBlend ? rawOffX * blend : rawOffX);
        camZ = posRef.current.z + (activeBlend ? rawOffZ * blend : rawOffZ);
        camYRef.current = activeBlend
          ? activeBlend.fromY + (rawSwingY - activeBlend.fromY) * blend
          : rawSwingY;

        camVYRef.current = 0;
      } else if (camMode === "bodyflight") {
        // BODYFLIGHT: the body falls under gravity through an updraft blowing
        // up from the ground (the water surface right below it). How much of
        // that air it catches depends on its posture (KROPP stick): flat it
        // floats, the more upright (or head down) the faster it falls. Close
        // to the ground an air cushion catches it so it hovers at
        // bodyflightHoverHeight instead of landing. NAV (camera-relative) and
        // STRÖM (world-fixed) glide it sideways, as does banking KROPP.
        const yaw = yawRef.current;
        const fwdX = -Math.sin(yaw),
          fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw),
          rightZ = -Math.sin(yaw);
        const body = bodyStickRef.current;
        bodyflightPostureRef.current +=
          (Math.min(1, Math.abs(body.y)) - bodyflightPostureRef.current) *
          (1 - Math.exp(-physDt / 0.35));
        const posture = bodyflightPostureRef.current;

        const walkX = stickRef.current.x * rightX + stickRef.current.y * fwdX;
        const walkZ = stickRef.current.x * rightZ + stickRef.current.y * fwdZ;
        const targetVX =
          walkX * walkSpeed +
          driftWorldRef.current.x * driftSpeed +
          body.x * rightX * BODYFLIGHT_BANK_SPEED;
        const targetVZ =
          walkZ * walkSpeed +
          driftWorldRef.current.z * driftSpeed +
          body.x * rightZ * BODYFLIGHT_BANK_SPEED;
        const velXZ = bodyflightVelXZRef.current;
        const hBlend = 1 - Math.exp(-physDt / 0.6);
        velXZ.x += (targetVX - velXZ.x) * hBlend;
        velXZ.z += (targetVZ - velXZ.z) * hBlend;
        posRef.current.x += velXZ.x * physDt;
        posRef.current.z += velXZ.z * physDt;

        const g = 9.81 * Math.max(0, bodyflightGravityRef.current);
        const groundY = tornadoWaterHeightAt(posRef.current.x, posRef.current.z);
        const hover = Math.max(BODYFLIGHT_HOVER_MIN, bodyflightHoverHeightRef.current);
        const heightAboveGround = Math.max(0, posRef.current.y - groundY);
        const aboveHover = posRef.current.y - groundY - hover;
        const air =
          Math.max(0, bodyflightAirflowRef.current) *
          Math.exp(-heightAboveGround / BODYFLIGHT_AIR_FALLOFF);
        const cd =
          BODYFLIGHT_CD_FLAT +
          ((body.y < 0 ? BODYFLIGHT_CD_HEAD_DOWN : BODYFLIGHT_CD_UPRIGHT) - BODYFLIGHT_CD_FLAT) *
            posture;
        let vy = bodyflightVelYRef.current;
        const rel = air - vy;
        let ay = -g + BODYFLIGHT_DRAG * cd * rel * Math.abs(rel);
        // Air cushion: once falling fast enough that it couldn't stop at the
        // hover line by itself, brake at exactly the rate that does (v²/2d),
        // so even a head-down dive eases to a stop instead of hitting the
        // water.
        if (vy < 0 && aboveHover > 0) {
          const brake = (vy * vy) / (2 * Math.max(0.5, aboveHover));
          if (brake > 8) ay = Math.max(ay, brake);
        }
        // Within a few meters of the hover line a damped spring takes over
        // from gravity and holds the body there with a slow bob. It only
        // ever pushes up, so a strong updraft can still lift a flat body
        // away from the ground.
        const cushionZone = 4 + hover;
        if (aboveHover < cushionZone) {
          const w0 = 1 - Math.max(0, aboveHover) / cushionZone;
          const w = w0 * w0 * (3 - 2 * w0);
          const k = 6;
          const spring = k * (0.25 * Math.sin(t * 0.9) - aboveHover) - 2 * 0.7 * Math.sqrt(k) * vy;
          ay += Math.max(0, spring - ay) * w;
        }
        vy = Math.max(-150, Math.min(150, vy + ay * physDt));
        posRef.current.y += vy * physDt;
        if (posRef.current.y < groundY + 0.3) {
          posRef.current.y = groundY + 0.3;
          vy = Math.max(0, vy);
        }
        bodyflightVelYRef.current = vy;

        // TORNADO/VIRVEL: the same swirl round posRef as FLYG's — NAV/STRÖM
        // carry the whole whirlwind and only TO CENTER pulls the orbit in/out
        // (see updateTornadoLiveRadius above). The updraft particles swirl
        // round the same center, and vortexBlendRef opens a real whirlpool
        // in the water below.
        {
          if (tornadoOnRef.current) {
            updateTornadoLiveRadius(tornadoRadialSpeedRef.current * walkSpeed);
          }
          const tornadoDirSign = tornadoDirectionRef.current === "ccw" ? -1 : 1;
          const tornadoOmega =
            0.35 * tornadoSpeedRef.current * tornadoDirSign * tornadoBlendRef.current;
          tornadoAngleRef.current += tornadoOmega * physDt;
          const ang = tornadoAngleRef.current;
          const liveRadius = tornadoLiveRadiusRef.current;
          camX = posRef.current.x + Math.cos(ang) * liveRadius * tornadoBlendRef.current;
          camZ = posRef.current.z + Math.sin(ang) * liveRadius * tornadoBlendRef.current;
          tornadoCloudActive = tornadoBlendRef.current > 0.003;
          tornadoCloudX = posRef.current.x;
          tornadoCloudZ = posRef.current.z;
          tornadoCloudRadius = tornadoRadiusRef.current;
          tornadoCloudHeight = swingHeightRef.current;
          tornadoCloudY =
            tornadoWaterHeightAt(tornadoCloudX, tornadoCloudZ) +
            tornadoCloudYOffsetRef.current +
            tornadoCloudHeight / 2;
          tornadoCloudAngle = ang;
        }
        camYRef.current = posRef.current.y;
        camVYRef.current = 0;
      } else {
        // NAV-spaken är kamera-relativ: stick.y "framåt" ska alltid röra sig
        // dit kameran för tillfället tittar (yaw), inte fast världs -z, annars
        // känns det som att man åker åt fel håll så fort man har svängt.
        // STRÖM (driften) representerar en ström i en fast riktning och
        // förblir därför i världsrymden, orörd av kamerans rotation.
        const yaw = yawRef.current;
        const fwdX = -Math.sin(yaw),
          fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw),
          rightZ = -Math.sin(yaw);
        const walkX = stickRef.current.x * rightX + stickRef.current.y * fwdX;
        const walkZ = stickRef.current.x * rightZ + stickRef.current.y * fwdZ;
        posRef.current.x += (walkX * walkSpeed + driftWorldRef.current.x * driftSpeed) * physDt;
        posRef.current.z += (walkZ * walkSpeed + driftWorldRef.current.z * driftSpeed) * physDt;
        // TORNADO/WHIRLPOOL: while swimming, an optional circular swirl added
        // on top of the normal current-driven position — posRef.current
        // (still driven by NAV/STRÖM exactly as above) keeps acting as the
        // whirlpool's own center, so it drifts wherever the current carries
        // it while the view corkscrews (and, per vortexBlendRef above, a real
        // water vortex opens) around that point — this is the old standalone
        // VIRVEL mode's feel, reached here via the top HUD's WHIRLPOOL toggle
        // instead of its own camera mode. Purely a rendered offset (never
        // written back into posRef.current), so it never feeds back into the
        // drift/current physics above.
        {
          // Manual radial control: NAV and STRÖM move the whole whirlpool
          // (its center, posRef) above, and only the TO CENTER dial pulls
          // the orbit in/out — see updateTornadoLiveRadius above.
          if (tornadoOnRef.current) {
            updateTornadoLiveRadius(tornadoRadialSpeedRef.current * walkSpeed);
            // WHIRLPOOL CAMERA "down": the orbit keeps tightening at the
            // SEQUENCE DRAG SPEED until the camera reaches the center, and
            // since the camera floats on the funnel (surfaceY below) it rides
            // the whirlpool all the way down to its center depth.
            const cyc = whirlpoolCycleRef.current;
            if (
              tornadoCameraBehaviorRef.current === "down" &&
              !tornadoSequenceOnRef.current &&
              cyc.phase !== "resetting"
            ) {
              tornadoLiveRadiusRef.current = stepToward(
                tornadoLiveRadiusRef.current,
                0,
                Math.max(0.1, tornadoSequenceDragSpeedRef.current),
                physDt,
              );
            }
            // WHIRLPOOL CYCLE: note when the camera reaches the center (the
            // AUTO RESET delay counts from here) and, with LIFT AT CENTER on,
            // lift up and swing in the middle: GUNGA with the orbit kept at
            // the center, the whirlpool still turning beneath.
            const atCenter =
              Math.abs(tornadoLiveRadiusRef.current) < 0.5 && tornadoBlendRef.current > 0.9;
            if (cyc.phase === "run" && atCenter) {
              const lift = tornadoCenterLiftRef.current;
              whirlpoolCycleRef.current = { phase: "center", sinceMs: now, lifted: lift };
              if (lift) {
                keepTornadoRadiusOnModeSwitchRef.current = true;
                setCameraMode("swing");
              }
            } else if (cyc.phase === "center" && !atCenter && !cyc.lifted) {
              // Pulled back out by hand (TO CENTER): the cycle runs again.
              whirlpoolCycleRef.current = { phase: "run", sinceMs: now, lifted: false };
            }
          }
          const tornadoDirSign = tornadoDirectionRef.current === "ccw" ? -1 : 1;
          const tornadoOmega =
            0.35 * tornadoSpeedRef.current * tornadoDirSign * tornadoBlendRef.current;
          tornadoAngleRef.current += tornadoOmega * physDt;
          const ang = tornadoAngleRef.current;
          // Signed — see the comment on updateTornadoLiveRadius above and its
          // twin in the noclip/watercraft branch.
          const liveRadius = tornadoLiveRadiusRef.current;
          camX = posRef.current.x + Math.cos(ang) * liveRadius * tornadoBlendRef.current;
          camZ = posRef.current.z + Math.sin(ang) * liveRadius * tornadoBlendRef.current;
          tornadoCloudActive = tornadoBlendRef.current > 0.003;
          tornadoCloudX = posRef.current.x;
          tornadoCloudY = camYRef.current ?? 0;
          tornadoCloudZ = posRef.current.z;
          tornadoCloudRadius = tornadoRadiusRef.current;
          tornadoCloudHeight = tornadoCloudRadius * TORNADO_CLOUD_HEIGHT_SCALE;
          tornadoCloudAngle = ang;
        }
      }

      // HAVSDRIFT: the open water keeps carrying the player — a circle or a
      // random wander (apps/open-drift/OpenDrift.ts) — on top of NAV/STRÖM in every
      // mode. It moves posRef (the whirlpool/ride/pendulum center) and the
      // camera together, so it never turns the view, and it's eased in and
      // out. VÄRLDSGRÄNS's wrap below plus the camera-centred planes make
      // the drift endless in any direction.
      {
        const d = openDrift.step(
          physDt,
          !(camMode === "swing" && swingCordActiveRef.current),
          apps.isOn("open-drift")
            ? openDriftSettingsRef.current
            : { ...openDriftSettingsRef.current, openDriftOn: false },
        );
        if (d.dx !== 0 || d.dz !== 0) {
          posRef.current.x += d.dx;
          posRef.current.z += d.dz;
          camX += d.dx;
          camZ += d.dz;
        }
      }

      // STRÖMMAR: scene streams carry the player along their local X axis
      // and scene whirlpools pull harder the closer the player gets
      // (apps/streamify). Moves posRef and the camera together, like HAVSDRIFT.
      // Crossing into a whirlpool's throat switches the whirlpool mode on.
      {
        const d = streamifyRt.step(
          physDt,
          posRef.current.x,
          posRef.current.z,
          !(camMode === "swing" && swingCordActiveRef.current),
          tornadoDirectionRef.current === "ccw" ? -1 : 1,
          streamifySettingsRef.current,
        );
        if (d.dx !== 0 || d.dz !== 0) {
          posRef.current.x += d.dx;
          posRef.current.z += d.dz;
          camX += d.dx;
          camZ += d.dz;
        }
        if (d.enteredWhirlpool) setTornadoOn(true);
        // STRÖMMAR: ease the view round to look along the current while it
        // carries the player (streamifyFaceFlow).
        if (streamifySettingsRef.current.streamifyFaceFlow && d.inStream) {
          yawRef.current = easeYawToward(
            yawRef.current,
            d.flowX,
            d.flowZ,
            physDt,
            0.8,
            Math.hypot(d.flowX, d.flowZ),
          );
        }
        const prev = streamifyStatusRef.current;
        if (prev.whirlpool !== d.inWhirlpool || prev.stream !== d.inStream) {
          const next = { whirlpool: d.inWhirlpool, stream: d.inStream };
          streamifyStatusRef.current = next;
          setStreamifyStatus(next);
        }
      }

      // ROAMING: the Roaming Android app's motion broadcasts (walk, run, lean)
      // push the player camera-relative like the NAV stick, at up to NAV
      // speed × STYRKA, accelerating toward the motion's intensity and
      // gliding to a stop when it eases off (apps/roaming/RoamingMotion.ts).
      // Moves posRef and the camera together, like HAVSDRIFT above.
      {
        const d = roamingRt.step(
          physDt,
          !(camMode === "swing" && swingCordActiveRef.current),
          limitMax("navSpeed", extremeNow),
          yawRef.current,
          apps.isOn("roaming")
            ? roamingSettingsRef.current
            : { ...roamingSettingsRef.current, roamingOn: false },
        );
        if (d.dx !== 0 || d.dz !== 0) {
          posRef.current.x += d.dx;
          posRef.current.z += d.dz;
          camX += d.dx;
          camZ += d.dz;
        }
        // Gestures mapped to wave / sway actions (apps/roaming/gestures.ts).
        for (const a of roamingRt.takeActions()) roamingActionsRef.current(a);
      }

      // VIND STRÖM: a wind-driven surface current (~3.5 % of the wind
      // speed, downwind) carrying posRef and the camera together, so it
      // never turns the view. GUNGA's pendulum owns camX/camZ, so it's
      // skipped there.
      {
        const d = wind.current(
          physDt,
          camMode !== "swing" && !indoorsNow,
          apps.isOn("wind") ? windSettingsRef.current : windOff(windSettingsRef.current),
        );
        if (d.dx !== 0 || d.dz !== 0) {
          posRef.current.x += d.dx;
          posRef.current.z += d.dz;
          camX += d.dx;
          camZ += d.dz;
        }
      }

      // VÄRLDSGRÄNS (world boundary): wrap x/z to the opposite edge once the
      // camera crosses ±worldBoundarySize — invisible below since the ocean/
      // floor/cloud planes recenter on the camera every frame regardless of
      // its absolute position (see wrapAxis above).
      if (worldBoundaryOnRef.current) {
        const halfXZ = Math.max(50, worldBoundarySizeRef.current);
        const wrappedX = wrapAxis(posRef.current.x, halfXZ);
        const wrappedZ = wrapAxis(posRef.current.z, halfXZ);
        if (wrappedX !== posRef.current.x) {
          collisionRef.current?.reset();
          camX += wrappedX - posRef.current.x;
          posRef.current.x = wrappedX;
        }
        if (wrappedZ !== posRef.current.z) {
          collisionRef.current?.reset();
          camZ += wrappedZ - posRef.current.z;
          posRef.current.z = wrappedZ;
        }
      }

      // Rekentrera ytan, botten och molnlagret runt kameran varje frame så
      // de ändliga planen (och havsringen, se OCEAN_FAR_INNER_RADIUS) alltid
      // täcker synfältet — vågorna och sandtexturen räknas ut i world space
      // (se shadrarna ovan) så att
      // flytta meshen bara skiftar vilket fönster av det oändliga fältet som
      // visas, utan att mönstret hoppar. Resultatet upplevs som en oändlig
      // vattenyta/botten oavsett hur långt kameran driver.
      ocean.position.x = camX;
      ocean.position.z = camZ;
      farOcean.position.x = camX;
      farOcean.position.z = camZ;
      floor.position.x = camX;
      floor.position.z = camZ;
      midClouds.position.x = camX;
      midClouds.position.z = camZ;
      skyClouds.position.x = camX;
      skyClouds.position.z = camZ;

      // TORNADO CLOUD: unlike the infinite-tiling decks above (which just
      // recenter on the camera every frame, never representing a real world
      // position), this mesh sits at the active tornado's actual center —
      // tornadoCloudX/Y/Z/Radius/Angle, set by whichever of the swing/noclip
      // branches above had its own tornado spin engaged this frame. MOLN
      // TONING's shared fade rate (cloudFadeSpeedRef) eases uOpacity toward
      // on/off instead of popping visible/invisible on toggle, exactly like
      // the mid/sky cloud decks.
      const tornadoCloudWanted = tornadoCloudOnRef.current && tornadoCloudActive;
      tornadoCloudFadeRef.current +=
        ((tornadoCloudWanted ? 1 : 0) - tornadoCloudFadeRef.current) *
        Math.min(1, dt * cloudFadeSpeedRef.current);
      tornadoCloudUniforms.uOpacity.value = tornadoCloudFadeRef.current;
      tornadoCloud.visible = tornadoCloudFadeRef.current > 0.003;
      if (tornadoCloud.visible) {
        tornadoCloud.position.set(tornadoCloudX, tornadoCloudY, tornadoCloudZ);
        tornadoCloud.rotation.y = tornadoCloudAngle;
        const topRadius = tornadoCloudRadius * TORNADO_CLOUD_TOP_SCALE;
        tornadoCloud.scale.set(topRadius, tornadoCloudHeight, topRadius);
        tornadoCloudUniforms.uTime.value = t;
        tornadoCloudUniforms.uCloudScroll.value.x = Math.cos(tornadoCloudAngle) * 0.3;
        tornadoCloudUniforms.uCloudScroll.value.y = Math.sin(tornadoCloudAngle) * 0.3;
      }

      const normalSurfaceY = waveHeight(
        camX,
        camZ,
        t,
        ampRef.current,
        regularRef.current,
        regularCrossRef.current,
        regularPeriodRef.current,
        wavePeakRef.current,
        dirRad,
        realisticRef.current,
        fftWaveComponents,
        dyingRef.current,
        dyingWaveComponents,
        dyingAmpRef.current,
        dyingWaveT,
        freqRef.current,
        heaveSkewRef.current,
        standingRef.current,
        sloshRef.current,
        swellAmpRef.current,
        swellT,
      );
      // Blend the whirlpool's own radial surface in on top of the normal
      // wave as vortexBlendRef eases in/out, so the water gradually deepens
      // into (or fills back in from) the vortex instead of the camera's
      // buoyancy/goggles/underwater checks below snapping between the two
      // formulas the instant TORNADO toggles or cameraMode switches.
      const surfaceY0 =
        vortexBlendRef.current > 0.0008
          ? normalSurfaceY +
            (whirlpoolSurfaceHeight(
              camX - posRef.current.x,
              camZ - posRef.current.z,
              t,
              ampRef.current,
              regularPeriodRef.current,
              tornadoOpeningRef.current,
              freqRef.current,
              tornadoDirectionRef.current === "ccw" ? -1 : 1,
              tornadoCenterDepthRef.current,
            ) -
              normalSurfaceY) *
              vortexBlendRef.current
          : normalSurfaceY;
      const surfaceY = sceneWhirlpoolY(surfaceY0, camX, camZ, t);

      // BODYFLIGHT updraft particles: fade in with the mode, rise from the
      // ground at each one's share of the updraft (which thins out with
      // height, like the physics above), respawn at the ground once past the
      // top of the column, and wrap round the square column so the body
      // never flies out of them. With TORNADO on they also swirl round the
      // whirlwind's center.
      {
        const want = camMode === "bodyflight" ? 1 : 0;
        bodyflightParticleFade += (want - bodyflightParticleFade) * Math.min(1, dt * 2);
        if (bodyflightParticleFade < 0.003) bodyflightParticleFade = 0;
        const air = Math.max(0, bodyflightAirflowRef.current);
        const count = Math.round(
          BODYFLIGHT_MAX_PARTICLES * Math.min(1, air / BODYFLIGHT_AIRFLOW_MAX),
        );
        bodyflightParticles.visible = bodyflightParticleFade > 0 && count > 0;
        if (bodyflightParticles.visible) {
          bodyflightParticleMat.opacity = 0.8 * bodyflightParticleFade;
          // Particles live in the same space as the physics (water level
          // 0); NIVÅ/DJUP lift the rendered water by levelY, so lift them too.
          bodyflightParticles.position.y = levelY;
          bodyflightParticleGeo.setDrawRange(0, count);
          const half = BODYFLIGHT_PARTICLE_HALF;
          const groundY = normalSurfaceY;
          const camHeight = Math.max(0, (camYRef.current ?? groundY) - groundY);
          const columnTop = Math.max(60, camHeight + 40);
          const pos = bodyflightParticlePos;
          if (!bodyflightParticlesSeeded) {
            bodyflightParticlesSeeded = true;
            for (let i = 0; i < BODYFLIGHT_MAX_PARTICLES; i++) {
              pos[i * 3] = camX + (Math.random() * 2 - 1) * half;
              pos[i * 3 + 1] = groundY + Math.random() * columnTop;
              pos[i * 3 + 2] = camZ + (Math.random() * 2 - 1) * half;
            }
          }
          const swirl =
            tornadoBlendRef.current > 0.003
              ? 0.35 *
                1.6 *
                tornadoSpeedRef.current *
                (tornadoDirectionRef.current === "ccw" ? -1 : 1) *
                tornadoBlendRef.current *
                dt
              : 0;
          const cs = Math.cos(swirl),
            sn = Math.sin(swirl);
          const cx = posRef.current.x,
            cz = posRef.current.z;
          for (let i = 0; i < count; i++) {
            const ix = i * 3;
            let x = pos[ix],
              y = pos[ix + 1],
              z = pos[ix + 2];
            const h = Math.max(0, y - groundY);
            y +=
              Math.max(1.5, air * Math.exp(-h / BODYFLIGHT_AIR_FALLOFF)) *
              bodyflightParticleSpeed[i] *
              dt;
            if (swirl !== 0) {
              const dx = x - cx,
                dz = z - cz;
              x = cx + dx * cs - dz * sn;
              z = cz + dx * sn + dz * cs;
            }
            if (y > groundY + columnTop || y < groundY - 2) {
              y = groundY + Math.random() * 2;
              x = camX + (Math.random() * 2 - 1) * half;
              z = camZ + (Math.random() * 2 - 1) * half;
            }
            if (x - camX > half) x -= 2 * half;
            else if (x - camX < -half) x += 2 * half;
            if (z - camZ > half) z -= 2 * half;
            else if (z - camZ < -half) z += 2 * half;
            pos[ix] = x;
            pos[ix + 1] = y;
            pos[ix + 2] = z;
          }
          bodyflightParticleAttr.needsUpdate = true;
        }
      }

      // "Watercraft" camera mode: the raft (see WatercraftRig) floats on the
      // real rendered ocean by sampling the exact same waveHeight() the
      // camera itself floats on above — just at the raft's own fixed world
      // position instead of the camera's. Roll/pitch are a light cosmetic
      // sway rather than a true wave-slope estimate (cheap, and plenty
      // convincing at the raft's size). Building/sculpting input (see the
      // pointer handlers near the renderer setup below) only takes effect
      // while this mode is active; the rig itself no-ops while hidden.
      const watercraftRig = watercraftRigRef.current;
      if (watercraftRig) {
        if (camMode === "watercraft") {
          const raftSurfaceY = waveHeight(
            WATERCRAFT_RAFT_X,
            WATERCRAFT_RAFT_Z,
            t,
            ampRef.current,
            regularRef.current,
            regularCrossRef.current,
            regularPeriodRef.current,
            wavePeakRef.current,
            dirRad,
            realisticRef.current,
            fftWaveComponents,
            dyingRef.current,
            dyingWaveComponents,
            dyingAmpRef.current,
            dyingWaveT,
            freqRef.current,
            heaveSkewRef.current,
            standingRef.current,
            sloshRef.current,
            swellAmpRef.current,
            swellT,
          );
          watercraftRig.setBob(
            raftSurfaceY - 0.3,
            Math.cos(t * 0.33) * 0.02,
            Math.sin(t * 0.5 + 0.4) * 0.035,
          );
          watercraftRig.tick(camera);
        }
        watercraftRig.setVisible(camMode === "watercraft");
      }

      // SURGE: an independent, slow back-and-forth current — the same
      // "carried by water" feeling as SVAJ below, but decoupled from the
      // wave's heave entirely: it runs on its own clock (t, not
      // heaveNorm/surfaceY) so it keeps gently carrying the camera fore/aft
      // even while the wave itself is flat or SVAJ is off. Computed once per
      // frame, mode-independent — like DEPTH DRIFT above it — since neither
      // the direction rotation nor the oscillator depend on which camMode is
      // active; only whether the resulting offset gets applied below does
      // (skipped for GUNGA/swing, whose pendulum arc already fully owns
      // camX/camZ, same as SVAJ skips it).
      let surgeX = 0,
        surgeZ = 0;
      {
        const rotMode = surgeRotationModeRef.current;
        const rotSpeedRad = (surgeRotationSpeedRef.current * Math.PI) / 180;
        if (rotMode === "cw" || rotMode === "ccw") {
          surgeAngleRef.current += (rotMode === "cw" ? -1 : 1) * rotSpeedRad * physDt;
        } else if (rotMode === "random") {
          // Damped random walk in angular *velocity* rather than raw angle
          // jitter — reads as the current's heading gradually swinging
          // around instead of visibly jittering frame to frame, closer to
          // how a real current's direction actually shifts.
          surgeRandomAngVelRef.current += (Math.random() * 2 - 1) * rotSpeedRad * physDt;
          surgeRandomAngVelRef.current *= Math.max(0, 1 - physDt * 0.5);
          surgeAngleRef.current += surgeRandomAngVelRef.current * physDt;
        }
        surgeWorldRef.current = {
          x: Math.sin(surgeAngleRef.current),
          z: Math.cos(surgeAngleRef.current),
        };

        const suAmp = surgeAmpRef.current;
        let surgeTargetX = 0,
          surgeTargetZ = 0;
        if (suAmp > 0.001) {
          const ss = Math.max(0.02, surgeSpeedRef.current);
          const cyc = Math.sin(t * ss * 0.4);
          surgeTargetX = suAmp * cyc * surgeWorldRef.current.x;
          surgeTargetZ = suAmp * cyc * surgeWorldRef.current.z;
        }
        // Same spring-damped ease as SVAJ's swK/swC below, so SURGE reads
        // like the same kind of floating inertia rather than snapping
        // straight to its target every frame.
        const suK = 5 + 20 * Math.max(0.05, surgeSpeedRef.current);
        const suC = 2 * 0.6 * Math.sqrt(suK);
        const surgeAX = suK * (surgeTargetX - surgePosRef.current.x) - suC * surgeVelRef.current.x;
        const surgeAZ = suK * (surgeTargetZ - surgePosRef.current.z) - suC * surgeVelRef.current.z;
        surgeVelRef.current.x += surgeAX * physDt;
        surgeVelRef.current.z += surgeAZ * physDt;
        surgePosRef.current.x += surgeVelRef.current.x * physDt;
        surgePosRef.current.z += surgeVelRef.current.z * physDt;
        if (camMode !== "swing") {
          surgeX = surgePosRef.current.x;
          surgeZ = surgePosRef.current.z;
        }
      }

      // The wave-following buoyancy spring and current/sway drift apply only
      // in float mode — noclip/watercraft fly free of the wave surface and
      // swing already set camYRef.current to its pendulum height above. In
      // float mode, surfaceY already blends in the water whirlpool's own
      // depression when TORNADO is on (see vortexBlendRef above), so the
      // buoyancy spring below naturally rides the camera down into it —
      // exactly the old standalone VIRVEL mode's feel.
      let swayX = 0,
        swayZ = 0;
      if (camMode === "float") {
        // KORSVÅG: ride one merged, regular wave instead of the two crossing
        // trains' raw sum, which turned choppy and uneven as soon as the
        // bather moved (see lib/crossSeaHeave.ts). heaveSurfaceY is what
        // the buoyancy spring and sway follow below; surfaceY itself (the
        // underwater/goggles checks) stays the real rendered surface.
        const crossSmooth =
          regularRef.current &&
          regularCrossRef.current &&
          !standingRef.current &&
          !realisticRef.current &&
          !dyingRef.current;
        const crossWeight = 1 - vortexBlendRef.current;
        const crossCorrAt = (tt: number) =>
          crossSmooth && crossWeight > 0.0008
            ? crossSeaHeaveCorrection(
                camX,
                camZ,
                tt,
                ampRef.current,
                regularPeriodRef.current,
                wavePeakRef.current,
                dirRad,
                freqRef.current,
                heaveSkewRef.current,
                sloshRef.current,
                crossSeaHeave.cos,
                crossSeaHeave.sin,
              ) * crossWeight
            : 0;
        if (crossSmooth) {
          crossSeaHeave.update(
            crossSeaGapAt(camX, camZ, dirRad, regularPeriodRef.current, freqRef.current),
            dt,
          );
        } else {
          crossSeaHeave.reset();
        }
        const heaveSurfaceY = surfaceY + crossCorrAt(t);
        // Compute wave vertical velocity first so buoyancy can react to it.
        // Clamp it too, not just the anticipatory peek below: on a dropped
        // frame (large dt) a sharp crest can still alias into a real spike
        // here even without any forward lookahead involved, which is exactly
        // the failure mode on the low-end devices this dial should stay safe
        // for.
        if (prevSurfaceRef.current === null) prevSurfaceRef.current = heaveSurfaceY;
        const effectiveAmp = ampRef.current + swellAmpRef.current;
        const maxBaseSlope = effectiveAmp * 8.0;
        const surfVel = Math.max(
          -maxBaseSlope,
          Math.min(maxBaseSlope, (heaveSurfaceY - prevSurfaceRef.current) / Math.max(dt, 1e-4)),
        );
        prevSurfaceRef.current = heaveSurfaceY;

        // Anticipatory velocity: peek slightly into the future so buoyancy
        // reacts at the *start* of a wave rise (trough) rather than mid-rise.
        // Sharper crests (higher SPETS) have very brief, near-cusp peaks — a
        // fixed lead samples a secant slope that can land right on that cusp
        // and wildly over/underestimate the true derivative, which used to
        // spike anticipVel and make the spring ring (the SPETS/heave wobble).
        // Shrink the lookahead hard as sharpness rises, hard-clamp the raw
        // secant slope to a sane bound, and lean harder on the already-exact
        // small-dt surfVel instead of the error-prone long peek.
        const peakK = Math.min(1, Math.max(0, (wavePeakRef.current - 1) / 5));
        // ANTICIPATION (waveAnticipationRef, VÅGOR settings tab) scales both
        // how far ahead this peeks and how much of that peek leans on the
        // target below — 0 makes buoyancy purely reactive (tracks only the
        // current surface height, prone to visibly lagging a crest), 1 is
        // the tuned default. Larger base lead → buoyancy reacts as soon as
        // the wave begins to rise, not after it has already lifted the
        // surface past the camera. At the default TEMPO/GUNGA-hastighet the
        // spring itself (see k/zeta below) lags its target by roughly a
        // fifth of the wave period, so a lead of 0.7 (paired with a 0.55
        // futureBias) under-corrected for it — the camera was still visibly
        // rising after the surface had already crested, i.e. reacting to
        // the wave hitting it instead of anticipating it. The default of 1
        // was raised until a numeric replay of this spring against the
        // default wave settings put the camera's own height peak within
        // noise of the surface's peak instead of trailing it.
        const anticipation = waveAnticipationRef.current;
        const lead = anticipation / (1 + peakK * 6.0);
        const futureNormalSurf = waveHeight(
          camX,
          camZ,
          t + lead,
          ampRef.current,
          regularRef.current,
          regularCrossRef.current,
          regularPeriodRef.current,
          wavePeakRef.current,
          dirRad,
          realisticRef.current,
          fftWaveComponents,
          dyingRef.current,
          dyingWaveComponents,
          dyingAmpRef.current,
          dyingWaveT + lead,
          freqRef.current,
          heaveSkewRef.current,
          standingRef.current,
          sloshRef.current,
          swellAmpRef.current,
          swellT +
            (speedRef.current > 0.001 ? lead / speedRef.current : lead) * swellSpeedRef.current,
        );
        // Mirror surfaceY's own vortexBlendRef blend here too (using the same
        // current-frame blend value, since it eases too slowly over ~1.4s for
        // the short `lead` lookahead to matter) — otherwise, whenever TORNADO
        // is on, futureSurf silently drops back to the plain ocean while
        // surfaceY includes the whirlpool's real depression, and the mismatch
        // between the two feeds a large spurious anticipatory velocity into
        // the buoyancy spring below, fighting the vortex and reading as janky
        // heave instead of a smooth ride down into it.
        const futureSurf0 =
          vortexBlendRef.current > 0.0008
            ? futureNormalSurf +
              (whirlpoolSurfaceHeight(
                camX - posRef.current.x,
                camZ - posRef.current.z,
                t + lead,
                ampRef.current,
                regularPeriodRef.current,
                tornadoOpeningRef.current,
                freqRef.current,
                tornadoDirectionRef.current === "ccw" ? -1 : 1,
                tornadoCenterDepthRef.current,
              ) -
                futureNormalSurf) *
                vortexBlendRef.current
            : futureNormalSurf;
        const futureSurf =
          sceneWhirlpoolY(futureSurf0, camX, camZ, t + lead) + crossCorrAt(t + lead);
        const maxSlope = effectiveAmp * 6.0;
        const rawAnticip = Math.max(
          -maxSlope,
          Math.min(maxSlope, (futureSurf - heaveSurfaceY) / Math.max(lead, 1e-4)),
        );
        const blend = 1 - peakK * 0.85;
        const anticipVel = rawAnticip * blend + surfVel * (1 - blend);
        // Low-pass the velocity estimate before it drives the spring — but
        // only while REALISTISKA VÅGOR or DÖENDE VÅG is actually driving the
        // height field. Both sum many out-of-phase frequency components (see
        // fftOceanSpectrum.ts), so a secant slope taken over the `lead`
        // lookahead window (and even the frame-to-frame surfVel) jitters in a
        // way the old 2-4 term analytic sine never did. But this filter's
        // time constant (~1/8s) is comparable to or slower than REGELBUNDEN's
        // own oscillation period at higher TEMPO values (e.g. LEGACY's
        // waveSpeed=5 defaults to a ~1.4s main-term period), so applying it
        // unconditionally lagged and phase-distorted that wave's already
        // exact motion too — felt as heave/sway repeatedly slowing down
        // instead of moving at a constant rate. Skip it for the plain
        // analytic modes, where the raw estimate was always exact anyway.
        const usesFftWaveform = realisticRef.current || dyingRef.current || swellAmpRef.current > 0;
        if (usesFftWaveform) {
          const velSmoothing = Math.min(1, dt * 8);
          anticipVelSmoothRef.current += (anticipVel - anticipVelSmoothRef.current) * velSmoothing;
        } else {
          anticipVelSmoothRef.current = anticipVel;
        }
        const anticipVelSmoothed = anticipVelSmoothRef.current;

        const amp = effectiveAmp;
        const b = buoyRef.current;
        const sub = submergeRef.current;
        const lift = floatLiftRef.current;
        // VÅGFORM = SKVALPANDE: the camera floats by real, lagging buoyancy
        // rather than anticipating the wave — no feed-forward here, and a much
        // softer spring while the water is rising past it (below) — so when
        // the surge lifts the surface quickly the camera is briefly swallowed
        // and then bobs back up, instead of riding perfectly on top.
        const sloshing =
          vortexBlendRef.current <= 0.0008 &&
          regularRef.current &&
          sloshRef.current &&
          !standingRef.current &&
          !realisticRef.current &&
          !dyingRef.current;
        // Feed-forward the future surface height into the target so the camera
        // starts moving in sync with the incoming wave instead of chasing it.
        // Weighted toward the future sample (see `lead`/ANTICIPATION above)
        // so most of the spring's own tracking lag gets cancelled by the
        // time the real wave arrives, rather than leaving the camera to
        // visibly catch up after the crest has already passed under it.
        // Scales with the same ANTICIPATION dial as `lead`, clamped below 1
        // so the target never extrapolates past the future sample itself.
        const futureBias = sloshing ? 0 : Math.min(0.95, 0.75 * anticipation);
        const anticipSurf = heaveSurfaceY * (1 - futureBias) + futureSurf * futureBias;
        const cap = amp * 1.4;
        // Smooth ramp instead of Math.max(0, anticipVel): the hard clamp has
        // a slope discontinuity right where anticipVel crosses zero, which
        // is exactly the rising-to-falling transition at the wave crest —
        // rawLift below has no such gate, so this was the one place putting
        // a kink in targetY right at the top of the wave, felt as choppiness
        // there. Softness is a small fraction of maxSlope so the ramp still
        // reads as max(0, x) away from the crossing.
        const diveSoftness = maxSlope * 0.12;
        const diveRamp =
          (anticipVelSmoothed +
            Math.sqrt(anticipVelSmoothed * anticipVelSmoothed + diveSoftness * diveSoftness)) /
          2;
        const rawDive = diveRamp * sub * 0.6 * (0.6 + amp * 0.6);
        const rawLift = anticipVelSmoothed * lift * 0.35 * (0.6 + amp * 0.6);
        const diveOffset = Math.min(cap, rawDive);
        const liftOffset = Math.max(-cap, Math.min(cap, rawLift));
        // HUVA's KLÄDER PÅVERKAR FLYTFÖRMÅGA: the float suit and the clothes
        // worn over it move the float line (0 while HUVA is off).
        // SPELARE V2: with the float belt on, the waves lift the belt and
        // the belt holds the body (eyes = camera) up by the waist; with it
        // off, natural buoyancy below replaces this spring altogether.
        const pv2 = playerV2SettingsRef.current;
        const pv2On = apps.isOn("player-v2");
        const pv2BeltLift = pv2On ? playerV2BeltLift(pv2) : 0;
        const targetY =
          anticipSurf +
          heightRef.current -
          diveOffset +
          liftOffset +
          clothingBuoyancyOffset() +
          pv2BeltLift;

        if (camYRef.current === null) camYRef.current = targetY;
        // Cutting stiffness in the previous pass fixed the hard bounce but
        // broke heave sync: the wave's own angular frequency (~0.9*waveSpeed,
        // a few rad/s at defaults) was no longer well below the spring's
        // natural frequency (sqrt(k)), so it started visibly lagging the
        // wave. Stiffness is restored to its original value — needed for the
        // spring to track the wave's frequency closely — and instead only
        // damping is pushed up, close to critical. The "hard hit and bounce"
        // feeling was underdamping (zeta 0.32) causing overshoot/oscillation
        // after a fast snap, not the fast snap itself; near-critical damping
        // keeps the same fast, well-synced tracking but removes the overshoot
        // so it settles smoothly instead of bouncing.
        const kBase = (10 + 26 * bobSpeedRef.current) * (1 + peakK * 0.2);
        // SKVALPANDE: while the surface is above the camera's float line the
        // upward pull is a fifth as stiff and less damped, so a fast surge
        // rise outruns it (≈1-2 m under at the default WAVE AMP) and the
        // camera then floats back up; above the line it falls back at the
        // usual rate so it never hangs in the air. GUNGA-hastighet still
        // scales both.
        const rising = sloshing && camYRef.current < targetY;
        const k = rising ? kBase * 0.2 : kBase;
        const zeta = rising ? 0.6 : 0.85 + peakK * 0.1;
        const c = 2 * zeta * Math.sqrt(k);
        const gravity = (1.2 + 3 * amp) * b * sub - (1.0 + 2 * amp) * b * lift;
        if (pv2On && playerV2NaturalBuoyancy(pv2)) {
          // SPELARE V2, belt off: the body's own buoyancy against gravity
          // and water drag; NAV forward swims where you look (up/down),
          // HÖJD swims straight up/down. The sea bed (DJUP) stops it.
          const pitchNow = pitchRef.current;
          const swim = Math.max(
            -1,
            Math.min(1, stickRef.current.y * Math.sin(pitchNow) + vertStickRef.current.y),
          );
          const next = playerV2BuoyancyStep(
            pv2,
            { y: camYRef.current, vy: camVYRef.current },
            {
              surfaceY: surfaceY,
              floorY: -Math.max(0.5, floorDepthRef.current) - levelY,
              swim,
            },
            physDt,
          );
          camYRef.current = next.y;
          camVYRef.current = next.vy;
        } else {
          const ay = k * (targetY - camYRef.current) - c * camVYRef.current - gravity;
          camVYRef.current += ay * physDt;
          camYRef.current += camVYRef.current * physDt;
        }

        // "Sway" drift — phase-locked to the vertical wave heave so the body
        // swings in rhythm with the up/down bob instead of on an unrelated
        // clock. Driven straight off the camera's own surfaceY (the same
        // signal that drives the vertical bob). tanh (instead of a hard
        // clamp) keeps the curve continuously rounded through the crest and
        // trough rather than clipping flat, so both the SVAJ dial wander and
        // the SVAJ pad below always peak together with the heave.
        const heaveNorm = swayHeaveNorm(heaveSurfaceY, amp);

        const swAmp = swayAmpRef.current;
        let swayTargetX = 0,
          swayTargetZ = 0;
        if (swAmp > 0.001) {
          const ws = swaySpeedRef.current; // 0..1
          const dirRadS = (waveDirRef.current * Math.PI) / 180;
          // Same -90deg (perpendicular) offset from the wave's own travel
          // direction as before; kept in step with waveHeight()'s
          // compass-bearing convention (x=sin(dir), z=cos(dir)) above.
          const dx = Math.cos(dirRadS);
          const dz = -Math.sin(dirRadS);
          // Slow directional bias envelope (unchanged tempo knob) so the
          // along-wave push doesn't feel like a constant shove.
          const bias = swayBiasRef.current;
          const st = t * Math.max(0.02, ws);
          const biasEnv = Math.sin(st * 0.09) * 0.5 + 0.5; // 0..1
          swayTargetX = swAmp * (heaveNorm * dx + bias * dx * biasEnv * 1.2);
          swayTargetZ = swAmp * (heaveNorm * dz + bias * dz * biasEnv * 1.2);
        }
        // SKVALPANDE carries the camera back and forth with the sloshing
        // water, along the direction the wave dial points (the same
        // compass-bearing convention as waveHeight(): x=sin, z=cos), riding
        // the same sway spring so it keeps a floating body's inertia.
        if (sloshing) {
          const drift = SLOSH_DRIFT * ampRef.current * sloshShift(t, heaveSkewRef.current);
          swayTargetX += drift * Math.sin(dirRad);
          swayTargetZ += drift * Math.cos(dirRad);
        }

        // Directional sway from the sticky SVAJ pad — the pad was set relative
        // to the camera's look direction at the moment it was touched, but the
        // real push it represents is fixed in world space from then on
        // (swayWorldRef; padToWorldXZ), so it no longer silently rotates just
        // because the camera looks elsewhere afterwards. Amplitude follows the
        // same heaveNorm signal as the wander above, so pad-driven sway is
        // phase-locked to the vertical bob too. Distance from pad center = how
        // far the camera swings in that direction.
        const dirX = swayWorldRef.current.x;
        const dirZ = swayWorldRef.current.z;
        if (Math.abs(dirX) + Math.abs(dirZ) > 0.001) {
          // Base amplitude scale in meters — reuse SVAJ dial if set, otherwise
          // give the pad its own reasonable range so it works standalone.
          const padAmp = swAmp > 0.001 ? swAmp : 12;
          swayTargetX += padAmp * dirX * heaveNorm;
          swayTargetZ += padAmp * dirZ * heaveNorm;
        }

        // VIND SVAJ: the wind leans the floating body downwind, breathing
        // with the gusts, through the same sway spring.
        swayTargetX += wind.swayOffset.x;
        swayTargetZ += wind.swayOffset.z;

        // Ease toward the sway target with a light spring instead of snapping
        // straight to it every frame. Without this the horizontal sway was
        // rigidly locked to the analytic wave value — perfectly synced, but
        // reading as mechanically "dragged" since it had no inertia, unlike
        // the vertical bob below which already springs toward its target.
        // Giving sway the same kind of momentum makes it read as a floating
        // body being carried by the wave. SVAJ TEMPO still sets how snappy
        // that response is (higher = tighter to the heave, lower = looser).
        const swK = 5 + 20 * Math.max(0.05, swaySpeedRef.current);
        const swZeta = 0.6;
        const swC = 2 * swZeta * Math.sqrt(swK);
        const swayAX = swK * (swayTargetX - swayPosRef.current.x) - swC * swayVelRef.current.x;
        const swayAZ = swK * (swayTargetZ - swayPosRef.current.z) - swC * swayVelRef.current.z;
        swayVelRef.current.x += swayAX * physDt;
        swayVelRef.current.z += swayAZ * physDt;
        swayPosRef.current.x += swayVelRef.current.x * physDt;
        swayPosRef.current.z += swayVelRef.current.z * physDt;
        swayX = swayPosRef.current.x;
        swayZ = swayPosRef.current.z;
      } else if (camMode === "noclip" || camMode === "watercraft") {
        // Ambient HEAVE/SWAY: purely cosmetic wave motion layered on top of
        // noclip's free-flight position, only while "still" (FRITT
        // FALL/OMVÄND STIGNING already pin the vertical rate, so heave would
        // just be swamped by it) — unlike FLYT/VIRVEL's buoyancy above, this
        // isn't a physical response to floating, so it applies the same
        // whether the camera is high above or deep under the surface.
        // Targets fall back to 0 whenever a toggle is off or the camera is
        // rising/falling, so the same easing that eases fall/rise (using the
        // same NOCLIP EASE "grace" dial) also eases HEAVE/SWAY in and out
        // instead of snapping.
        const stillNow = !noclipFreeFallOnRef.current && !noclipReverseRiseOnRef.current;
        const easeTau = Math.max(0.02, noclipVertEaseTimeRef.current);
        const heaveBlend = 1 - Math.exp(-physDt / easeTau);
        const heaveTarget = stillNow && noclipHeaveOnRef.current ? surfaceY : 0;
        noclipHeaveOffsetRef.current += (heaveTarget - noclipHeaveOffsetRef.current) * heaveBlend;
        camYRef.current = posRef.current.y + noclipHeaveOffsetRef.current;

        let swayTargetX = 0,
          swayTargetZ = 0;
        if (stillNow && noclipSwayOnRef.current) {
          const amp = ampRef.current + swellAmpRef.current;
          const heaveNorm = swayHeaveNorm(surfaceY, amp);
          const swAmp = swayAmpRef.current;
          if (swAmp > 0.001) {
            const ws = swaySpeedRef.current;
            const dirRadS = (waveDirRef.current * Math.PI) / 180;
            const dx = Math.cos(dirRadS);
            const dz = -Math.sin(dirRadS);
            const bias = swayBiasRef.current;
            const st = t * Math.max(0.02, ws);
            const biasEnv = Math.sin(st * 0.09) * 0.5 + 0.5;
            swayTargetX = swAmp * (heaveNorm * dx + bias * dx * biasEnv * 1.2);
            swayTargetZ = swAmp * (heaveNorm * dz + bias * dz * biasEnv * 1.2);
          }
          const dirX = swayWorldRef.current.x;
          const dirZ = swayWorldRef.current.z;
          if (Math.abs(dirX) + Math.abs(dirZ) > 0.001) {
            const padAmp = swAmp > 0.001 ? swAmp : 12;
            swayTargetX += padAmp * dirX * heaveNorm;
            swayTargetZ += padAmp * dirZ * heaveNorm;
          }
        }
        if (stillNow && noclipSwayOnRef.current) {
          swayTargetX += wind.swayOffset.x;
          swayTargetZ += wind.swayOffset.z;
        }
        const swK = 5 + 20 * Math.max(0.05, swaySpeedRef.current);
        const swZeta = 0.6;
        const swC = 2 * swZeta * Math.sqrt(swK);
        const swayAX = swK * (swayTargetX - swayPosRef.current.x) - swC * swayVelRef.current.x;
        const swayAZ = swK * (swayTargetZ - swayPosRef.current.z) - swC * swayVelRef.current.z;
        swayVelRef.current.x += swayAX * physDt;
        swayVelRef.current.z += swayAZ * physDt;
        swayPosRef.current.x += swayVelRef.current.x * physDt;
        swayPosRef.current.z += swayVelRef.current.z * physDt;
        swayX = swayPosRef.current.x;
        swayZ = swayPosRef.current.z;
      }

      // VÄRLDSGRÄNS (world boundary): y wraps the same way as x/z above, once
      // it crosses ±worldBoundaryHeight — skipped for GUNGA (swing), whose
      // height is a bounded pendulum formula recomputed fresh every frame
      // (see rawSwingY above), not a free-roaming position that needs a loop
      // back around. When worldBoundaryYExtend is on (the default) the extra
      // cloud layers above already make this wrap invisible; when it's off,
      // y still wraps, just without that cover.
      if (worldBoundaryOnRef.current && camMode !== "swing" && camYRef.current !== null) {
        const halfY = Math.max(50, worldBoundaryHeightRef.current);
        const wrappedY = wrapAxis(camYRef.current, halfY);
        if (wrappedY !== camYRef.current) {
          collisionRef.current?.reset();
          camYRef.current = wrappedY;
          posRef.current.y = wrappedY;
        }
      }

      // Manual XYZ camera offset (POS X/Y/Z dials) — applied after physics so
      // the user can nudge the viewpoint without disturbing the buoyancy loop.
      // camYRef.current is only null before the very first frame sets it (in
      // whichever mode-specific branch above ran this frame). TORNADO SEQUENCE's
      // "lift" offset is added here (rather than into camYRef.current itself)
      // so it stays a purely rendered nudge — for float mode in particular,
      // baking it into camYRef.current would feed back into next frame's
      // buoyancy spring (which targets the real wave surface) and just get
      // sprung back down instead of actually lifting the view.
      // FREAK OUT: the carousel ride, a mode of its own like TORNADO — it runs
      // on top of whichever camera mode is active (with GUNGA both swings
      // simply add up) as a purely rendered offset + view rotation, never fed
      // back into posRef/camYRef, so floating's buoyancy spring and the other
      // modes' physics carry on untouched underneath. Turning it on (or
      // switching modes while it's on) eases in along a smoothstep over
      // FREAK_OUT_EASE_S seconds — zero velocity at both ends, so neither the
      // seat offset nor the view tilt ever jerks — and every ride axis is
      // relative to the heading captured when the ride starts from rest.
      // The ring spins at full speed from the very first frame (the whole
      // ride's blend already eases it in); freakOutRotBlendRef only ramps
      // the spin when ROTATION is toggled while the ride is running. With
      // ALTERNATE, cos() of its own clock smoothly reverses the spin.
      {
        const FREAK_OUT_EASE_S = 1.6;
        const freakOutSeatTargetAngle = () => {
          if (!freakOutSeatsOnRef.current) return 0;
          const n = freakOutSeatCountClamp(freakOutSeatCountRef.current);
          const k = Math.min(n, Math.max(1, Math.round(freakOutCameraSeatRef.current)));
          return ((k - 1) / n) * Math.PI * 2;
        };
        const foTarget = freakOutOnRef.current && apps.isOn("ride") ? 1 : 0;
        if (foTarget > 0 && freakOutRampRef.current <= 0) {
          freakOutYawRef.current = yawRef.current;
          freakOutSwingPhaseRef.current = 0;
          freakOutOscPhaseRef.current = 0;
          freakOutRotBlendRef.current = freakOutRotationOnRef.current ? 1 : 0;
          freakOutSeatAngleRef.current = freakOutSeatTargetAngle();
        }
        const foStep = physDt / FREAK_OUT_EASE_S;
        freakOutRampRef.current =
          foTarget > freakOutRampRef.current
            ? Math.min(foTarget, freakOutRampRef.current + foStep)
            : Math.max(foTarget, freakOutRampRef.current - foStep);
        const foLin = freakOutRampRef.current;
        const foBlend = foLin * foLin * (3 - 2 * foLin);
        freakOutBlendRef.current = foBlend;
        if (foBlend > 0.0005 && tornadoOnRef.current) {
          // FREAK OUT + TORNADO = a chair swing (slänggunga): the arm stands
          // straight up at the whirlpool's center and the ring turns with
          // the whirlpool, so the view's seat is wherever TORNADO's orbit
          // already carries the camera (camX/camZ round posRef). The ride's
          // own swing and spin step aside; instead the seat hangs from the
          // ring and swings out with the spin, tan φ = ω²r/g.
          freakOutChairSwing = true;
          {
            let d = freakOutSeatTargetAngle() - freakOutSeatAngleRef.current;
            d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
            freakOutSeatAngleRef.current += d * (1 - Math.exp(-physDt / 0.5));
          }
          _foChairDir.set(camX - posRef.current.x, 0, camZ - posRef.current.z);
          const r = _foChairDir.length();
          if (r > 1e-4) _foChairDir.multiplyScalar(1 / r);
          else _foChairDir.set(1, 0, 0);
          const omega = 0.35 * tornadoSpeedRef.current * tornadoBlendRef.current;
          const tiltTarget = Math.atan2(omega * omega * r, 9.81);
          freakOutChairTiltRef.current +=
            (tiltTarget - freakOutChairTiltRef.current) * (1 - Math.exp(-physDt / 0.8));
          const tilt = freakOutChairTiltRef.current;
          // The view hangs this far below where its seat meets the ring.
          const hang = Math.max(
            0.3,
            freakOutSeatRingY(freakOutSeatPostLengthClamp(freakOutSeatPostLengthRef.current)),
          );
          _foOffset
            .copy(_foChairDir)
            .multiplyScalar(hang * Math.sin(tilt))
            .setY(hang * (1 - Math.cos(tilt)));
          _foChairDown.copy(_foChairDir).multiplyScalar(Math.sin(tilt)).setY(-Math.cos(tilt));
          _foQuat.setFromUnitVectors(_foDown, _foChairDown);
          _foChairDir.multiplyScalar(r);
          if (foBlend < 0.9995) {
            _foOffset.multiplyScalar(foBlend);
            _foQuat.slerpQuaternions(_foIdentity, _foQuat, foBlend);
          }
          freakOutViewActive = true;
        } else if (foBlend > 0.0005) {
          freakOutSwingPhaseRef.current +=
            0.6 * Math.max(0, Math.min(5, freakOutSwingSpeedRef.current)) * physDt;
          const { first: foSwingAngle, second: foSwingAngle2 } = rideSwingAngles(
            freakOutSwingPhaseRef.current,
            freakOutSwingAngleRef.current,
            freakOutSwingAngle2Ref.current,
          );
          freakOutRotBlendRef.current +=
            ((freakOutRotationOnRef.current ? 1 : 0) - freakOutRotBlendRef.current) *
            (1 - Math.exp(-physDt / 0.4));
          // How much the arm is really swinging (0 with next to no swing
          // angle or speed), which ties the ring's spin to the swing below.
          const foSwingSync =
            Math.min(
              1,
              Math.max(
                Math.abs(freakOutSwingAngleRef.current),
                Math.abs(freakOutSwingAngle2Ref.current),
              ) / 25,
            ) * Math.min(1, Math.max(0, freakOutSwingSpeedRef.current) / 0.1);
          let foDir = freakOutRotationDirectionRef.current === "ccw" ? -1 : 1;
          if (freakOutRotationOscillateRef.current) {
            freakOutOscPhaseRef.current +=
              0.5 * Math.max(0.01, freakOutRotationOscillateSpeedRef.current) * physDt;
            // Alternating: while the arm swings, the ring turns one way on
            // each pass and reverses at the swing's turnarounds (the
            // swing's angle is A·sin(phase), so cos(phase) changes sign
            // there); without a swing it alternates on its own timer.
            // EVERY OTHER: √2·cos((phase − π/2)/2) only changes sign at
            // every other turnaround (phase = 3π/2 + 2kπ) and is ±1 at the
            // bottom of each pass, where the drive takes hold.
            const foSwingAlt = freakOutRotationOscillateEveryOtherRef.current
              ? Math.max(
                  -1,
                  Math.min(
                    1,
                    Math.SQRT2 * Math.cos((freakOutSwingPhaseRef.current - Math.PI / 2) / 2),
                  ),
                )
              : Math.cos(freakOutSwingPhaseRef.current);
            foDir *=
              foSwingSync * foSwingAlt + (1 - foSwingSync) * Math.cos(freakOutOscPhaseRef.current);
          }
          // The ring slows at the swing's turnarounds. PEAK SPEED sets the
          // remaining speed there (0 stops the ring); RECOVERY shapes how
          // quickly it accelerates back toward full speed on the return.
          const swingSpeed = Math.abs(Math.cos(freakOutSwingPhaseRef.current));
          const recoveryIntensity = Math.max(
            0.25,
            Math.min(4, freakOutRotationRecoveryRef.current),
          );
          const recoveryProgress = 1 - Math.pow(1 - swingSpeed, recoveryIntensity);
          const recoveryEase = recoveryProgress * recoveryProgress * (3 - 2 * recoveryProgress);
          const peakSpeed = Math.max(0, Math.min(1, freakOutRotationPeakSpeedRef.current));
          const foSpinScale = 1 - foSwingSync * (1 - peakSpeed - (1 - peakSpeed) * recoveryEase);
          // PEAK SPIN-UP (TOPPSTÖT): no jolt. The ring's spin builds up
          // gradually as the swing climbs toward its peak angle on either
          // side, is fastest right at the peak, and winds back down on the
          // way back to the middle, then builds again toward the next peak.
          // The extra spin follows sin²(phase) of the swing (0 at the
          // bottom, 1 at each peak, smooth everywhere), so the spin
          // accelerates and decelerates smoothly rather than snapping.
          // freakOutKickRef eases the strength itself so switching it on/off
          // or dragging the slider never jumps either.
          {
            const kickTarget = freakOutRotationKickOnRef.current
              ? Math.max(0, freakOutRotationKickRef.current)
              : 0;
            freakOutKickRef.current +=
              (kickTarget - freakOutKickRef.current) * (1 - Math.exp(-physDt / 0.6));
          }
          const foPeakSin = Math.sin(freakOutSwingPhaseRef.current);
          const foPeakBoost = foSwingSync * freakOutKickRef.current * foPeakSin * foPeakSin;
          freakOutRingSpinRef.current =
            0.8 *
            Math.max(0, freakOutRotationSpeedRef.current) *
            foDir *
            (foSpinScale + foPeakBoost);
          freakOutRingAngleRef.current +=
            freakOutRingSpinRef.current * freakOutRotBlendRef.current * physDt;
          // SEATS: ride in the chosen seat by sitting that much further
          // round the ring, gliding the short way round when it changes.
          {
            let d = freakOutSeatTargetAngle() - freakOutSeatAngleRef.current;
            d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
            freakOutSeatAngleRef.current += d * (1 - Math.exp(-physDt / 0.5));
          }
          freakOutPose(
            _foOffset,
            _foQuat,
            freakOutYawRef.current,
            freakOutSwingAxisRef.current,
            foSwingAngle,
            freakOutSwingAxis2Ref.current,
            foSwingAngle2,
            Math.max(0, freakOutSwingLengthRef.current),
            Math.max(0, freakOutRingRadiusRef.current),
            freakOutRotationAxisRef.current,
            freakOutRingAngleRef.current + freakOutSeatAngleRef.current,
            !freakOutViewFixedHeadingRef.current,
            !freakOutRingLevelRef.current,
            swingCameraTiltRef.current,
            freakOutSeatsOnRef.current,
          );
          if (foBlend < 0.9995) {
            _foOffset.multiplyScalar(foBlend);
            _foQuat.slerpQuaternions(_foIdentity, _foQuat, foBlend);
          }
          freakOutViewActive = true;
        } else {
          _foOffset.set(0, 0, 0);
        }
      }

      // RIDE in SIMMARE: lift the whole ride (the view's seat and, since the
      // rig is anchored off camera.position, the rig with it) by the float
      // offset, faded with the ride's own blend and eased when the mode
      // changes underneath it. Like the rest of RIDE it is a rendered offset
      // only, so floating's buoyancy spring never sees it.
      {
        const liftTarget =
          camMode === "float"
            ? Math.max(0, freakOutFloatYOffsetRef.current) * freakOutBlendRef.current
            : 0;
        freakOutLiftRef.current +=
          (liftTarget - freakOutLiftRef.current) * (1 - Math.exp(-physDt / 0.4));
        if (Math.abs(freakOutLiftRef.current) < 1e-4 && liftTarget === 0)
          freakOutLiftRef.current = 0;
      }
      const camY =
        (camYRef.current ?? 0) +
        tornadoLiftOffsetRef.current * tornadoBlendRef.current +
        freakOutLiftRef.current;
      // Update the model before querying its collision geometry so bobbing and
      // rendering use the same transform in this frame.
      const mb = modelBobRef.current;
      const model = modelRef.current;
      if (mb && model) {
        let h: number;
        if (mb.bob.follow) {
          const normalS = waveHeight(
            mb.base.x,
            mb.base.z,
            t,
            ampRef.current,
            regularRef.current,
            regularCrossRef.current,
            regularPeriodRef.current,
            wavePeakRef.current,
            dirRad,
            realisticRef.current,
            fftWaveComponents,
            dyingRef.current,
            dyingWaveComponents,
            dyingAmpRef.current,
            dyingWaveT,
            freqRef.current,
            heaveSkewRef.current,
            standingRef.current,
            sloshRef.current,
            swellAmpRef.current,
            swellT,
          );
          const s0 =
            vortexBlendRef.current > 0.0008
              ? normalS +
                (whirlpoolSurfaceHeight(
                  mb.base.x - posRef.current.x,
                  mb.base.z - posRef.current.z,
                  t,
                  ampRef.current,
                  regularPeriodRef.current,
                  tornadoOpeningRef.current,
                  freqRef.current,
                  tornadoDirectionRef.current === "ccw" ? -1 : 1,
                  tornadoCenterDepthRef.current,
                ) -
                  normalS) *
                  vortexBlendRef.current
              : normalS;
          const s = sceneWhirlpoolY(s0, mb.base.x, mb.base.z, t);
          h = s * mb.bob.amp;
        } else {
          h = Math.sin(t * mb.bob.speed) * mb.bob.amp;
        }
        model.position.set(mb.base.x, mb.base.y + h, mb.base.z);
      }
      camera.position.set(
        camX + camOffXRef.current + swayX + surgeX + _foOffset.x,
        camY + camOffYRef.current + levelY + _foOffset.y,
        camZ + camOffZRef.current + swayZ + surgeZ + _foOffset.z,
      );
      const collisionOptions = collisionSettingsRef.current;
      const collisionActive = apps.isOn("collision") && collisionOptions.collisionOn;
      const collisionDebug = apps.isOn("collision") && collisionOptions.collisionDebug;
      if (model && (collisionActive || collisionDebug) && !collisionRef.current) {
        collisionRef.current = new SceneCollision(model, scene);
      }
      if (collisionRef.current) {
        const requested = camera.position.clone();
        collisionRef.current.move(camera.position, collisionActive, collisionDebug);
        const correction = camera.position.clone().sub(requested);
        posRef.current.x += correction.x;
        posRef.current.z += correction.z;
        if (camYRef.current !== null) camYRef.current += correction.y;
        if (camMode === "noclip" || camMode === "watercraft" || camMode === "bodyflight") {
          posRef.current.y += correction.y;
        }
      }
      // SWING CORD: hook → just above the camera (only while swinging
      // from a chosen hook).
      _cordEnd.copy(camera.position);
      _cordEnd.y += 0.25;
      updateSwingCord(
        camMode === "swing" && swingCordActiveRef.current ? swingCordHookRef.current : null,
        _cordEnd,
        dt,
      );
      // Look direction: normally level forward; with TORNADO FOLLOW CENTER
      // on, eases toward facing the tornado/whirlpool's own center instead
      // (så kameran följer med runt virveln och naturligt tittar ner mot
      // öppningen) — blended by tornadoBlendRef, the same continuous 0..1
      // "how tornado-y are we" value the position/spin transition already
      // eases with, so this only engages while TORNADO is actually spun up
      // and eases back to normal right along with it, instead of snapping
      // the instant the toggle or cameraMode flips.
      const lookY = camera.position.y;
      // Include the same horizontal offsets as camera.position (SVAJ sway +
      // SURGE current + manual POS X/Z dial) so the look target pans with the
      // camera instead of staying fixed — otherwise lookAt swivels the camera
      // to compensate, which reads as unwanted yaw rotation. This is what
      // keeps SURGE a pure translation: it shifts camera.position and this
      // look target by the exact same amount, so the view direction itself
      // never turns.
      const normalLookX = camera.position.x;
      const normalLookZ = camera.position.z - 20;
      // Aim at the tornado/whirlpool's own center — posRef.current, the same
      // anchor the orbit itself is centered on ("at the same xz spot") —
      // level with the camera so the throat is visible without the horizon
      // tilting.
      // Done as an extra yaw rather than by lerping the lookAt target toward
      // the center: the heading to the center follows the orbit angle
      // (PI/2 - angle, flipped when the signed radius carries the camera
      // through the middle), and turning by its change since
      // seedTornadoFacing keeps the center ahead without the lerped target
      // collapsing onto the camera when the center sits behind the old
      // look direction.
      const followYaw = tornadoFollowYaw(
        tornadoAngleRef.current,
        tornadoLiveRadiusRef.current,
        tornadoYawBaseRef.current,
        tornadoFollowCenterRef.current ? tornadoBlendRef.current : 0,
      );
      camera.lookAt(normalLookX, lookY, normalLookZ);

      // Rotation stick: yaw (x) + pitch (y). Integrate stick as angular velocity.
      const rotSpeed = 1.6; // rad/s at full deflection
      yawRef.current -= rotStickRef.current.x * rotSpeed * dt;
      pitchRef.current += rotStickRef.current.y * rotSpeed * dt;
      const lookSpin = lookSpinDeltas(lookSpinStickRef.current, rotSpeed, dt);
      yawRef.current += lookSpin.yaw;
      pitchRef.current += lookSpin.pitch;
      // Noclip allows a steeper look-up/down range since it drives full 3D
      // flight direction (see the forward vector above); other modes keep
      // the original, more conservative range.
      const maxPitch =
        camMode === "noclip" || camMode === "watercraft" || camMode === "bodyflight" ? 1.5 : 1.2;
      if (pitchRef.current > maxPitch) pitchRef.current = maxPitch;
      if (pitchRef.current < -maxPitch) pitchRef.current = -maxPitch;
      camera.rotateY(yawRef.current + followYaw);
      camera.rotateX(pitchRef.current);
      // BODYFLIGHT: banking the KROPP stick tilts the view with the body,
      // easing back level when let go or when leaving the mode.
      {
        const rollTarget = camMode === "bodyflight" ? -bodyStickRef.current.x * 0.35 : 0;
        bodyflightRollRef.current +=
          (rollTarget - bodyflightRollRef.current) * (1 - Math.exp(-dt / 0.3));
        if (Math.abs(bodyflightRollRef.current) > 1e-4) camera.rotateZ(bodyflightRollRef.current);
      }
      if (camMode === "swing" && swingCameraTiltRef.current) {
        _swingCameraQuat.slerpQuaternions(_swingIdentity, _swingQuat, swingCameraBlend);
        camera.quaternion.premultiply(_swingCameraQuat);
      }
      if (freakOutViewActive) camera.quaternion.premultiply(_foQuat);

      // FREAK OUT rig: posed from the same swing/ring rotations the camera's
      // seat just used (freakOutPose leaves them in _foQSwing/_foQRing/
      // _foAxisRing/_foSeat), anchored so the seat lands where the camera's
      // un-ridden rest position is, and faded in with the ride's blend.
      {
        const rig = freakOutRigRef.current;
        if (rig) {
          const showAny =
            freakOutShowArmRef.current ||
            freakOutShowTopRingRef.current ||
            freakOutShowHubRef.current ||
            freakOutSeatsOnRef.current ||
            freakOutShowFrameRef.current;
          rig.root.visible = freakOutViewActive && showAny;
          rig.frame.visible = rig.root.visible && freakOutShowFrameRef.current;
          if (rig.root.visible) {
            const armLen = Math.max(0, freakOutSwingLengthRef.current);
            layoutFreakOutRig(
              rig,
              armLen,
              freakOutChairSwing
                ? _foChairDir.length()
                : Math.max(0, freakOutRingRadiusRef.current),
              freakOutSeatsOnRef.current
                ? freakOutSeatRingY(freakOutSeatPostLengthClamp(freakOutSeatPostLengthRef.current))
                : -FREAK_OUT_SEAT_RING_DROP,
            );
            if (freakOutChairSwing) {
              // Upright arm over the whirlpool's center; the gondola turns
              // so its local +X points at the view's seat, which makes the
              // ring, spokes and seats turn in step with the whirlpool.
              rig.root.position
                .copy(camera.position)
                .sub(_foOffset)
                .sub(_foChairDir)
                .add(_foArm.set(0, armLen, 0));
              rig.root.quaternion.identity();
              rig.gondola.quaternion.setFromAxisAngle(
                _foUp,
                Math.atan2(-_foChairDir.z, _foChairDir.x),
              );
              rig.align.quaternion.identity();
              _foSeat.set(_foChairDir.length(), 0, 0);
            } else {
              // pivot = rest − seat + armLen·up, rest = camera.position − offset
              rig.root.position
                .copy(camera.position)
                .sub(_foOffset)
                .sub(_foSeat)
                .add(_foArm.set(0, armLen, 0));
              rig.root.quaternion.copy(_foQSwing);
              rig.gondola.quaternion.copy(_foQGondola);
              rig.align.quaternion.setFromUnitVectors(_foUp, _foAxisRing);
            }
            if (rig.frame.visible) {
              // Standing over the pivot, with the beam along the swing's
              // axis so the arm swings between the two ends. (In the chair
              // swing the arm stands still, so the frame keeps its heading.)
              layoutFreakOutFrame(rig, armLen, rig.ringRadius);
              rig.frame.position.copy(rig.root.position);
              if (!freakOutChairSwing)
                rig.frame.rotation.set(0, Math.atan2(-_foAxisSwing.z, _foAxisSwing.x), 0);
            }
            rig.arm.visible = freakOutShowArmRef.current;
            rig.topRing.visible = freakOutShowTopRingRef.current;
            const hubOn = freakOutShowHubRef.current;
            rig.hub.visible = hubOn;
            // The seats hang from the seat ring, so it stays while they do.
            rig.seatRing.visible = hubOn || freakOutSeatsOnRef.current;
            for (const spoke of rig.spokes) spoke.visible = hubOn;
            rig.seats.visible = freakOutSeatsOnRef.current;
            if (rig.seats.visible) {
              layoutFreakOutSeats(
                rig,
                freakOutSeatCountClamp(freakOutSeatCountRef.current),
                freakOutSeatAngleRef.current,
                freakOutSeatPostLengthClamp(freakOutSeatPostLengthRef.current),
                freakOutChairSwing ? freakOutChairTiltRef.current : 0,
              );
              for (const m of rig.suitMaterials) {
                m.opacity = freakOutBlendRef.current;
                m.depthWrite = freakOutBlendRef.current > 0.99;
              }
            }
            freakOutTint(rig.material, freakOutRingColorRef.current);
            freakOutTint(rig.armMaterial, freakOutArmColorRef.current);
            freakOutTint(rig.postMaterial, freakOutPostColorRef.current);
            freakOutTint(rig.frameMaterial, freakOutFrameColorRef.current);
            for (const m of rig.suitMaterials) freakOutTint(m, freakOutSeatColorRef.current);
            for (const m of [rig.material, rig.armMaterial, rig.postMaterial, rig.frameMaterial]) {
              m.opacity = freakOutBlendRef.current;
              m.depthWrite = freakOutBlendRef.current > 0.99;
            }
          }
        }
      }

      // STRÖM/SVAJ represent a real direction fixed in world space
      // (driftWorldRef/swayWorldRef); re-derive what that looks like relative
      // to the *current* look angle so the knobs visually rotate in place as
      // the camera looks around, instead of silently staying put while the
      // real direction they show drifts out of sync with the view.
      const driftDisp = worldXZToPad(
        driftWorldRef.current.x,
        driftWorldRef.current.z,
        yawRef.current,
      );
      if (
        Math.abs(driftDisp.x - driftDisplayRef.current.x) > 0.0015 ||
        Math.abs(driftDisp.y - driftDisplayRef.current.y) > 0.0015
      ) {
        driftDisplayRef.current = driftDisp;
        setDriftStick(driftDisp);
      }
      const waveDirMagnitude =
        Math.hypot(waveDirDisplayRef.current.x, waveDirDisplayRef.current.y) || 1;
      const waveDirWorld = bearingToWorldXZ(waveDirRef.current, waveDirMagnitude);
      const waveDirDisp = worldXZToPad(waveDirWorld.x, waveDirWorld.z, yawRef.current);
      if (
        Math.abs(waveDirDisp.x - waveDirDisplayRef.current.x) > 0.0015 ||
        Math.abs(waveDirDisp.y - waveDirDisplayRef.current.y) > 0.0015
      ) {
        waveDirDisplayRef.current = waveDirDisp;
        setWaveDirStick(waveDirDisp);
      }
      const swayDisp = worldXZToPad(swayWorldRef.current.x, swayWorldRef.current.z, yawRef.current);
      if (
        Math.abs(swayDisp.x - swayDisplayRef.current.x) > 0.0015 ||
        Math.abs(swayDisp.y - swayDisplayRef.current.y) > 0.0015
      ) {
        swayDisplayRef.current = swayDisp;
        setSwayStick(swayDisp);
      }
      // SURGE has no draggable on-screen pad, but its direction can keep
      // moving on its own (surgeRotationMode cw/ccw/random) — re-syncing
      // this the same way keeps the SURGE DIRECTION dial's live bearing
      // readout in Settings honest while that's happening.
      const surgeDisp = worldXZToPad(
        surgeWorldRef.current.x,
        surgeWorldRef.current.z,
        yawRef.current,
      );
      if (
        Math.abs(surgeDisp.x - surgeDisplayRef.current.x) > 0.0015 ||
        Math.abs(surgeDisp.y - surgeDisplayRef.current.y) > 0.0015
      ) {
        surgeDisplayRef.current = surgeDisp;
        setSurgeStick(surgeDisp);
      }
      const noclipDriftDisp = worldXZToPad(
        noclipDriftWorldRef.current.x,
        noclipDriftWorldRef.current.z,
        yawRef.current,
      );
      if (
        Math.abs(noclipDriftDisp.x - noclipDriftDisplayRef.current.x) > 0.0015 ||
        Math.abs(noclipDriftDisp.y - noclipDriftDisplayRef.current.y) > 0.0015
      ) {
        noclipDriftDisplayRef.current = noclipDriftDisp;
        setNoclipDriftStick(noclipDriftDisp);
      }

      // Autosave the free-roam position/look direction (throttled) so it
      // survives a reload and can be jumped back to via the restore button.
      if (now - lastCamSaveMs > 1000) {
        lastCamSaveMs = now;
        saveCameraPose({
          x: posRef.current.x,
          z: posRef.current.z,
          y: posRef.current.y,
          yaw: yawRef.current,
          pitch: pitchRef.current,
        });
      }

      // Optional forward-leaning rotation: pitch into the direction of travel.
      // Default is a fixed forward horizon (no lean). Float-only — NAV means
      // something different (full 3D flight / no movement at all) in the
      // other two modes.
      if (leanRef.current && camMode === "float") {
        const leanPitch = stickRef.current.y * 0.12;
        camera.rotateX(leanPitch);
      }

      // Sync audio intensity with depth below surface — only when spatial
      // audio is enabled. Default: constant volume with no filtering.
      const depth = surfaceY - camY; // positive when underwater
      // HÖJDLJUD: above the water the water track fades out as the camera
      // rises (apps/wind/wind.ts altitudeMix), handing over to surface noise and
      // then wind (the VIND block below).
      const windAlt = altitudeMix(-depth);
      // VATTENLJUD ALLTID keeps the water track at full level at any height.
      const altWater =
        windSettingsRef.current.windAltitudeAudioOn && !windSettingsRef.current.windKeepWaterSound
          ? windAlt.water
          : 1;
      const a = audioRef.current;
      if (a?.kind === "native") {
        if (now - lastNativeDepthSyncMsRef.current >= 100) {
          lastNativeDepthSyncMsRef.current = now;
          const depthMult = audioSpatialRef.current
            ? depth > 0
              ? Math.min(1 + 0.35 * depth, 2.5)
              : 1
            : 1;
          const lpFreq = audioSpatialRef.current
            ? depth > 0
              ? Math.max(18000 - 4000 * depth, 500)
              : 18000
            : 18000;
          AmbientAudio.setDepth({ gain: depthMult * altWater, lowpass: lpFreq }).catch(() => {
            /* noop */
          });
        }
      } else if (a) {
        const audioNow = a.ctx.currentTime;
        if (audioSpatialRef.current) {
          // deeper -> louder (up to ~2.5x), faster ramp
          const depthMult = depth > 0 ? Math.min(1 + 0.35 * depth, 2.5) : 1;
          a.depthGain.gain.setTargetAtTime(depthMult * altWater, audioNow, 0.12);
          // deeper -> more muffled (lowpass closes)
          const lpFreq = depth > 0 ? Math.max(18000 - 4000 * depth, 500) : 18000;
          a.lp.frequency.setTargetAtTime(lpFreq, audioNow, 0.15);
        } else {
          a.depthGain.gain.setTargetAtTime(altWater, audioNow, 0.2);
          a.lp.frequency.setTargetAtTime(18000, audioNow, 0.2);
        }
      }

      // VIND sound (apps/wind): the air rushing past the ears, plus
      // HÖJDLJUD's surface noise and altitude breeze. windSoundUrl picks the
      // recorded track the VINDLJUD KÄLLA dial selected ("" = the built-in
      // synthesized wind).
      wind.sound(
        dt,
        camera,
        depth,
        fireworksAudioOnRef.current && !indoorsNow,
        apps.isOn("wind") ? windSettingsRef.current : windOff(windSettingsRef.current),
        windSoundUrlRef.current,
        // LUFTMOTSTÅND: own motion and the altitude layers, above water only.
        apps.isOn("air-resistance")
          ? airResistanceRt.input(dt, -depth, airResistanceSettingsRef.current)
          : null,
        // GUNGA: no rushing blow from the swing's own motion.
        camMode === "swing",
      );

      // Underwater tone-down factor: fades color/contrast as camera dips below surface.
      const uw = depth > 0 ? Math.min(depth / 2.5, 1) : 0;
      uniforms.uUnderwater.value += (uw - uniforms.uUnderwater.value) * Math.min(1, dt * 6);

      // Grumlighet (turbidity): feed the smoothed murk strength + submerged
      // state into the seafloor/mid-cloud/sky/ocean shaders, tinted toward
      // the current deep-water hue so the murk color matches the water
      // tint/time of day. Smoothed once here and fanned out everywhere else
      // reads it, so every surface stays in lockstep.
      floorUniforms.uTurbidity.value +=
        (turbidityRef.current - floorUniforms.uTurbidity.value) * Math.min(1, dt * 6);
      floorUniforms.uUnderwater.value = uniforms.uUnderwater.value;
      floorUniforms.uFogColor.value.copy(uniforms.uWaterDeep.value);
      midCloudUniforms.uTurbidity.value = floorUniforms.uTurbidity.value;
      midCloudUniforms.uUnderwater.value = uniforms.uUnderwater.value;
      midCloudUniforms.uFogColor.value.copy(uniforms.uWaterDeep.value);
      skyCloudUniforms.uTurbidity.value = floorUniforms.uTurbidity.value;
      skyCloudUniforms.uUnderwater.value = uniforms.uUnderwater.value;
      skyCloudUniforms.uFogColor.value.copy(uniforms.uWaterDeep.value);

      // VÄRLDSGRÄNS's y extension: tile more of the same sky-cloud layer at
      // fixed altitude steps around wherever the camera currently is (see
      // EXTEND_CLOUD_LAYER_*/cloudLayerJitter above), so climbing or diving
      // through the y boundary always shows more cloud deck ahead instead of
      // a hard edge. Positioned here — after the y-wrap above, not earlier
      // in the frame — so it always uses this frame's fully resolved (and,
      // if a wrap just happened, already-wrapped) camY: doing it earlier
      // left the layers positioned around the *pre-wrap* altitude for one
      // frame while the camera had already jumped to the post-wrap side —
      // the wrong world-space size/position, or entirely out of the
      // frustum, for exactly the frame the boundary was crossed. Each layer
      // has its own cloned material (see the setup effect above) so it can
      // fade its own opacity in/out independently — MOLN TONING, user-
      // adjustable — instead of popping visible/invisible when recycled to
      // a new altitude band or when the whole feature gates off; the
      // frame-varying uniforms skyCloudUniforms just got above (turbidity/
      // underwater/fog) are copied into each clone here too, alongside
      // time/scroll, since a clone's own uniforms object is independent.
      const extendLayers = extendCloudLayersRef.current;
      const extendLayerState = extendCloudLayerStateRef.current;
      // Unlike the procedural sky dome, the cloud decks are separate
      // transparent meshes, so they stay on over a skybox environment or a
      // backdrop image too — only the dome itself is replaced by those.
      const extendBandsOn =
        worldBoundaryOnRef.current && worldBoundaryYExtendRef.current && !lowEnd;
      const extendGateOn = extendBandsOn && skyCloudsOnRef.current;
      const extendFadeStep = Math.min(1, dt * cloudFadeSpeedRef.current);
      // 3D-MOLN's puffs for the same altitude bands; filled whenever the
      // bands exist, so the puffs can show without the flat layers too.
      const extend3dSlots: ExtendCloudSlot[] = [];
      if (extendBandsOn) {
        const baseIdx = Math.floor((camYRef.current ?? 0) / EXTEND_CLOUD_LAYER_SPACING);
        const half = Math.floor(EXTEND_CLOUD_LAYER_COUNT / 2);
        for (let i = 0; i < EXTEND_CLOUD_LAYER_COUNT; i++) {
          const index = baseIdx + (i - half);
          const jitter = cloudLayerJitter(index);
          extend3dSlots.push({
            index,
            y: index * EXTEND_CLOUD_LAYER_SPACING + levelY,
            jitterX: jitter.x,
            jitterZ: jitter.z,
          });
        }
      }
      if (extendGateOn) {
        const spacing = EXTEND_CLOUD_LAYER_SPACING;
        const camYNow = camYRef.current ?? 0;
        const baseIdx = Math.floor(camYNow / spacing);
        const half = Math.floor(extendLayers.length / 2);
        for (let i = 0; i < extendLayers.length; i++) {
          const layerIdx = baseIdx + (i - half);
          const jitter = cloudLayerJitter(layerIdx);
          const layer = extendLayers[i];
          const state = extendLayerState[i];
          if (state.layerIdx !== layerIdx) {
            state.layerIdx = layerIdx;
            state.opacity = 0;
          }
          state.opacity += (1 - state.opacity) * extendFadeStep;
          layer.visible = true;
          layer.position.set(camX + jitter.x, layerIdx * spacing + levelY, camZ + jitter.z);
          const lu = (layer.material as THREE.ShaderMaterial).uniforms;
          lu.uOpacity.value = state.opacity;
          lu.uTime.value = t;
          lu.uCloudScale.value = skyCloudsScaleRef.current;
          lu.uCloudScroll.value.x = t * 0.02;
          lu.uCloudScroll.value.y = t * 0.013;
          lu.uTurbidity.value = skyCloudUniforms.uTurbidity.value;
          lu.uUnderwater.value = skyCloudUniforms.uUnderwater.value;
          lu.uFogColor.value.copy(skyCloudUniforms.uFogColor.value);
        }
      } else {
        for (let i = 0; i < extendLayers.length; i++) {
          const layer = extendLayers[i];
          const state = extendLayerState[i];
          state.opacity += (0 - state.opacity) * extendFadeStep;
          if (state.opacity > 0.003) {
            layer.visible = true;
            (layer.material as THREE.ShaderMaterial).uniforms.uOpacity.value = state.opacity;
          } else {
            layer.visible = false;
            state.layerIdx = Number.NaN;
          }
        }
      }

      uniforms.uTurbidity.value = floorUniforms.uTurbidity.value;
      skyUniforms.uTurbidity.value = floorUniforms.uTurbidity.value;
      skyUniforms.uFogColor.value.copy(uniforms.uWaterDeep.value);

      // Free underwater fog on any loaded .glb model (default materials
      // already respect scene.fog) — density/color follow the same
      // grumlighet + submersion state as everything else. Zero above water
      // (uUnderwater=0) so distant objects (torus rings, .glb scenery) read
      // their real color/shape instead of washing out to the fog tint.
      const fog = scene.fog as THREE.FogExp2;
      fog.density = raytracedUnderwaterFogDensity(
        floorUniforms.uTurbidity.value,
        uniforms.uUnderwater.value,
        uniforms.uRtMix.value,
      );
      fog.color
        .copy(uniforms.uFogColor.value)
        .lerp(
          uniforms.uWaterDeep.value,
          floorUniforms.uTurbidity.value * uniforms.uUnderwater.value,
        );

      // Selectable wave material (sphere-map "matcap") + trochoidal wave
      // shape — both purely cosmetic dials on the ocean shader.
      uniforms.uSphereMix.value +=
        ((sphereMaterialRef.current && !lowEnd ? sphereStrengthRef.current : 0) -
          uniforms.uSphereMix.value) *
        Math.min(1, dt * 6);
      uniforms.uCloudSurface.value +=
        ((waterCloudsOnRef.current ? 1 : 0) - uniforms.uCloudSurface.value) * Math.min(1, dt * 3);
      // LOW GRAPHICS MODE skips the RAYTRACED material's offscreen passes.
      uniforms.uRtMix.value +=
        ((!lowEnd
          ? Math.max(
              raytracedMaterialRef.current ? raytracedStrengthRef.current : 0,
              surfaceIdRef.current === SKYBOX_SURFACE_ID && depth > 0
                ? Math.min(1, Math.max(0, reflStrengthRef.current))
                : 0,
            )
          : 0) -
          uniforms.uRtMix.value) *
        Math.min(1, dt * 6);
      uniforms.uTrochoid.value +=
        (trochoidRef.current - uniforms.uTrochoid.value) * Math.min(1, dt * 6);

      // Keep horizon level: no extra pitch/roll from buoyancy.

      sky.position.copy(camera.position);
      // The env skybox dome (DYGNSTONING/DYGNSBYTE/SOLTONING/SNÖTÄCKE) shares
      // the sky dome's 800-unit geometry, so it has to follow the camera too.
      // Left at the origin it acted like a nearby room: the panorama drifted
      // and stretched as the camera climbed or moved away, and only while one
      // of those effects had switched the backdrop from scene.background to
      // this dome, which is why it came and went.
      envDome.position.copy(camera.position);

      // What every app runtime gets to know about this frame (see
      // FrameContext in core/apps/types.ts).
      const decorationRoot = deco.getRoot();
      const insideIndoors = isInsideIndoorArea(camera.position, indoorAreasRef.current);
      const appFrame: FrameContext = {
        time: now / 1000,
        dt,
        camera,
        night: nightBackdropMix(todRef.current),
        underwater: uniforms.uUnderwater.value,
        waterLevel: ocean.position.y,
        insideIndoors,
        eyeAboveWater: camY - surfaceY,
        model: modelRef.current,
        sceneId: stringLightsSceneRef.current,
        extraRoots: decorationRoot ? [decorationRoot] : [],
        placingContent: decoPlacingRef.current,
        // VIRVELFRIZON: the whirlpool's area, centered where the water
        // vortex opens (uVortexCenter) and as wide as its orbit or throat.
        whirlpool: {
          active: tornadoTarget === 1,
          x: posRef.current.x,
          z: posRef.current.z,
          radius: Math.max(tornadoRadiusRef.current, tornadoOpeningRef.current),
        },
        lowEnd,
        pixelRatio: renderer.getPixelRatio(),
        pixelHeight: renderer.domElement.height,
        viewportHeight: mount.clientHeight,
        audioOn: fireworksAudioOnRef.current,
        light: {
          skyColor: uniforms.uSkyColor.value,
          horizonColor: uniforms.uHorizonColor.value,
          waterColor: uniforms.uWaterDeep.value,
          waterShallowColor: uniforms.uWaterShallow.value,
          sunColor: uniforms.uSunColor.value,
          sunDir: uniforms.uSunDir.value,
        },
      };

      // Backdrop / skybox priority:
      //  - A real environment skybox (scene.background) wins: hide the sky dome,
      //    ignore the flat DOM backdrop, keep an opaque clear behind it. A
      //    texture background paints unconditionally before anything else in
      //    the scene, so a TV panel's occluder can't punch a transparent hole
      //    through it the way it can through the procedural sky dome below —
      //    known limitation, only in this mode.
      //  - Otherwise an optional flat DOM backdrop hides the dome & clears alpha.
      //  - Otherwise the procedural sky dome renders as before, alpha
      //    cleared to 0 so a TV panel's occluder mesh (renderOrder -1000,
      //    see CSS3DTVManager) can reveal the CSS3D layer behind the canvas
      //    wherever nothing in the WebGL scene is actually in front of it.
      const envActive = envActiveRef.current;
      const useBackdrop = backdropRef.current > 0 && !envActive;
      sky.visible = !useBackdrop && !envActive;
      // MOLN TONING: ease opacity toward on/off instead of popping visible.
      // Not gated on backdrop/skybox: the cloud deck is its own transparent
      // mesh and should draw over them (only the sky dome is replaced).
      const skyCloudsTargetOn = skyCloudsOnRef.current && !lowEnd && !insideIndoors;
      skyCloudFadeRef.current +=
        ((skyCloudsTargetOn ? 1 : 0) - skyCloudFadeRef.current) *
        Math.min(1, dt * cloudFadeSpeedRef.current);
      skyCloudUniforms.uOpacity.value = skyCloudFadeRef.current;
      skyClouds.visible = skyCloudFadeRef.current > 0.003;

      // 3D-MOLN: each puff layer follows its flat deck's altitude and
      // on/off state (bottom only while BOTTEN is MOLN) unless its style
      // shows it on its own, fading with the same MOLN TONING speed. Also
      // the INFINITE CLOUD LAYERS' bands and the user's own MOLNLAGER.
      clouds3dFx.update(
        {
          time: t,
          dt,
          fadeSpeed: cloudFadeSpeedRef.current,
          camX,
          camY: camera.position.y,
          camZ,
          effectiveDepth,
          levelY,
          midHeight: midCloudsHeightRef.current,
          skyY: skyCloudsAltitudeRef.current + levelY,
          bottomDeckOn: bot.id === "clouds",
          midDeckOn: midCloudsOnRef.current && !lowEnd,
          skyDeckOn: skyCloudsTargetOn,
          extendDeckOn: extendGateOn,
          extendSlots: extend3dSlots,
          sunDir: uniforms.uSunDir.value,
          turbidity: floorUniforms.uTurbidity.value,
          underwater: uniforms.uUnderwater.value,
          fogColor: uniforms.uWaterDeep.value,
          insideIndoors,
          lowEnd,
        },
        apps.isOn("clouds-3d") ? clouds3dSettingsRef.current : CLOUDS_3D_DEFAULTS,
      );
      renderer.setClearColor(0x032033, envActive ? 1 : 0);

      // SKY PUFFS: individual puffy clouds that fade in and out around the camera.
      skyPuffsFx.update(
        { dt, camX, camZ, lowEnd, insideIndoors },
        apps.isOn("sky-puffs")
          ? skyPuffsSettingsRef.current
          : { ...skyPuffsSettingsRef.current, skyPuffsOn: false },
      );

      // The apps (src/apps/*): every runtime's frame(), in manifest order —
      // aurora, neon, string lights, snow, rain, fireworks, confetti, hood,
      // and the underwater fog overlay.
      underwaterFog.setElement(underwaterFogElRef.current);
      // SPELARE V2: which way the body faces and how it hangs while swinging
      // (the pendulum's last tilt and arm, from the swing branch above). The
      // body faces where the camera looks, so it takes the camera's whole
      // yaw, including the whirlpool's FOLLOW CENTER turn.
      if (playerV2Rt && playerV2Active(playerV2SettingsRef.current)) {
        const swingingNow = camMode === "swing";
        playerV2Rt.setPose({
          yaw: yawRef.current + followYaw,
          swinging: swingingNow,
          hang: swingingNow ? _swingQuat : null,
          ropeLength: swingingNow ? Math.max(0.5, _swingArm.length()) : 40,
        });
      }
      apps.frame(appFrame, appSettings);
      // KAMERAVYER: the main camera moves to its view (round the bather, or
      // a zoom-out) once every app has seen the eyes; the sky domes follow.
      if (apps.isOn("camera-views")) {
        cameraViewsRt.place(camera);
        sky.position.copy(camera.position);
        envDome.position.copy(camera.position);
      }
      // NORRSKEN is reflected in the water.
      uniforms.uAuroraGlow.value.copy(aurora.glow);
      uniforms.uAuroraElev.value = aurora.glowElevation;
      uniforms.uAuroraHeight.value = auroraSettingsRef.current.auroraHeight;
      // FYRVERKERI's flashes light the water (the scene lights are its own).
      for (let i = 0; i < FIREWORKS_LIGHTS; i++) {
        uniforms.uFwLightPos.value[i].copy(fireworks.lightPos[i]);
        uniforms.uFwLightCol.value[i].copy(fireworks.lightCol[i]);
      }

      // Cap actual GPU renders to targetFps (gogglesFpsCap instead while
      // SIMGLASÖGON is on, for its own lower thermal-friendly ceiling) —
      // camera/physics/uniforms above still update every rAF tick (cheap,
      // keeps input response and motion timing correct), only the expensive
      // renderer.render() draw call itself is skipped on the frames in
      // between. A cap of 0 or less renders every frame, uncapped. Render
      // every Nth tick (N from rafIntervalMsEstimate above) rather than
      // whenever enough wall-clock time has passed — see that estimate's
      // comment for why the wall-clock version reads as juddery.
      // PIP: the floating window gets its own (lower) cap, apps/pip/pipFrames.ts.
      const fpsCap = sceneFpsCap(
        gogglesOnRef.current ? gogglesFpsCapRef.current : targetFpsRef.current,
      );
      renderTickCount++;
      const ticksPerRender =
        fpsCap <= 0 ? 1 : Math.max(1, Math.round(1000 / fpsCap / rafIntervalMsEstimate));
      const renderDue = fpsCap <= 0 || renderTickCount % ticksPerRender === 0;
      rtPendingDt += dt;
      if (renderDue) {
        // RAYTRACED material: step the ripple sim and re-render caustics
        // (offscreen passes) only while it's visible.
        if (uniforms.uRtMix.value > 0.001) {
          raytracedWater.update({
            dt: rtPendingDt,
            camera,
            sunDir: uniforms.uSunDir.value,
            level: ocean.position.y,
            depth: uniforms.uFloorDepth.value,
            surfaceY: camera.position.y - (camY - surfaceY),
            swimmerOn: Math.abs(camY - surfaceY) < 1.5,
            shadowsOn: shadowsOnRef.current && !lowEnd,
          });
          // Depth of the solid scene behind the water (models, seafloor), for
          // depth-correct refraction of submerged items.
          raytracedWater.captureDepth(scene, camera, [floor]);
        } else {
          raytracedWater.sleep();
        }
        rtPendingDt = 0;
        // Must run before renderer.render() below — it syncs each TV
        // panel's invisible occluder mesh (added to `scene`) to the
        // panel's current transform, so the depth test that lets other 3D
        // objects properly occlude the panel uses this frame's position,
        // not last frame's.
        tvManager.render();
        const chromaticOn = chromaticAberrationOnRef.current && !lowEnd;
        const retroOn = retroOnRef.current && apps.isOn("retro");
        const analogTvOn = analogTvSettingsRef.current.analogTvOn && apps.isOn("analog-tv");
        const dof = apps.isOn("camera-views") ? cameraViewsRt.depthOfField() : null;
        if (chromaticOn || retroOn || analogTvOn || dof) {
          bokehPass.enabled = !!dof;
          if (dof) {
            const bu = bokehPass.uniforms as Record<string, { value: number }>;
            bu.focus.value = dof.focus;
            bu.aperture.value = dof.aperture;
            bu.maxblur.value = dof.maxblur;
          }
          chromaticAberrationPass.enabled = chromaticOn;
          retroPass.enabled = retroOn;
          analogTvPass.enabled = analogTvOn;
          if (analogTvOn) {
            const nowMs = performance.now();
            const s = analogTvSettingsRef.current;
            // VERTICAL ROLL 1 = about one picture height every 2 s.
            analogTvRollPos =
              (analogTvRollPos +
                (Math.min(250, nowMs - analogTvLastMs) / 1000) * s.analogTvRoll * 0.5) %
              1;
            analogTvLastMs = nowMs;
            renderer.getDrawingBufferSize(analogTvPass.uniforms.uResolution.value);
            updateAnalogTvUniforms(
              analogTvPass.uniforms as typeof ANALOG_TV_SHADER.uniforms,
              s,
              (nowMs / 1000) % 3600,
              renderer.getPixelRatio(),
              analogTvRollPos,
            );
          }
          // 0..1 dial value -> a max red/blue UV offset of 0..~3.5% of the
          // frame at its corners (see CHROMATIC_ABERRATION_SHADER above).
          chromaticAberrationPass.uniforms.uAmount.value =
            chromaticAberrationAmountRef.current * 0.05;
          if (retroOn) {
            const ru = retroPass.uniforms;
            renderer.getDrawingBufferSize(ru.uResolution.value);
            // RETRO PIXEL SIZE is in CSS pixels, so it looks the same at
            // any UPPLÖSNING / device pixel ratio.
            ru.uPixelSize.value = Math.max(1, retroPixelSizeRef.current * renderer.getPixelRatio());
            ru.uDither.value = retroDitherRef.current;
            ru.uScanlines.value = retroScanlinesRef.current;
            ru.uPalette.value = RETRO_PALETTE_INDEX[retroPaletteRef.current] ?? 0;
          }
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
        // SPELARE V2: the body parts closer than the near plane, on top.
        if (playerV2Rt && playerV2Active(playerV2SettingsRef.current) && apps.isOn("player-v2")) {
          playerV2Rt.renderNear(renderer, camera);
        }
        // KAMERAVYER windows: extra views drawn onto their screen rectangles.
        if (apps.isOn("camera-views") && cameraViewsRt.hasWindows()) {
          cameraViewsRt.renderWindows(renderer, scene, camera);
        }
        // THEREMIN: the camera picture, the instrument and the hands, over it all.
        thereminRt.render(renderer);
      }
      // From the window the scene shows in (a Document PiP window has its own frames).
      raf = requestSceneFrame(animate);
      clock.getDelta();
    };
    animate();

    return () => {
      cancelSceneFrame(raf);
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
      window.removeEventListener("pagehide", saveCameraPoseNow);
      saveCameraPoseNow();
      renderer.dispose();
      chromaticAberrationPass.dispose();
      bokehPass.dispose();
      retroPass.dispose();
      analogTvPass.dispose();
      composer.dispose();
      apps.dispose();
      scene.environment = null;
      iblTarget?.dispose();
      pmrem.dispose();
      envDomeMat.dispose();
      geo.dispose();
      farOcean.geometry.dispose();
      mat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      raytracedWater.dispose();
      midCloudGeo.dispose();
      midCloudMat.dispose();
      skyCloudGeo.dispose();
      skyCloudMat.dispose();
      tornadoCloudGeo.dispose();
      tornadoCloudMat.dispose();
      bodyflightParticleGeo.dispose();
      bodyflightParticleMat.dispose();
      scene.remove(cordMesh);
      cordGeo.dispose();
      cordMat.dispose();
      bodyflightDotTex.dispose();
      for (const layer of extendCloudLayersRef.current) {
        (layer.material as THREE.Material).dispose();
      }
      extendCloudLayersRef.current = [];
      extendCloudLayerStateRef.current = [];
      sandTex.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      if (modelRef.current) {
        collisionRef.current?.dispose();
        collisionRef.current = null;
        scene.remove(modelRef.current);
        disposeObject(modelRef.current);
        modelRef.current = null;
      }
      indoorAreasRef.current = [];
      modelBobRef.current = null;
      scene.background = null;
      if (envTextureRef.current) {
        envTextureRef.current.dispose();
        envTextureRef.current = null;
      }
      if (envNightTextureRef.current) {
        envNightTextureRef.current.dispose();
        envNightTextureRef.current = null;
      }
      envActiveRef.current = false;
      if (reflTexRef.current) {
        reflTexRef.current.dispose();
        reflTexRef.current = null;
      }
      whiteTex.dispose();
      reflWhiteTexRef.current = null;
      waterUniformsRef.current = null;
      freakOutRig.dispose();
      freakOutRigRef.current = null;
      sceneRef.current = null;
      rendererRef.current = null;
      oceanRef.current = null;
      farOceanRef.current = null;
      midCloudsMeshRef.current = null;
      skyCloudsMeshRef.current = null;
      tornadoCloudMeshRef.current = null;
      tvManager.dispose();
      tvManagerRef.current = null;
      torusRingsFxRef.current = null;
      detachDecorations();
      renderer.domElement.removeEventListener("pointerdown", onWatercraftPointerDown);
      renderer.domElement.removeEventListener("pointermove", onWatercraftPointerMove);
      renderer.domElement.removeEventListener("pointerup", onWatercraftPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onWatercraftPointerUp);
      watercraftRig.dispose();
      watercraftRigRef.current = null;
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Tracks whether the initial scene/skybox/surface picked up at mount have
  // each settled once (loaded, or determined there was nothing to load) —
  // used only to know when to hide the first-paint boot overlay below.
  // Deliberately never reset back to false: once the boot screen has hidden
  // once it stays hidden, even while the player later swaps to a different
  // scene/environment/surface and these same effects re-run.
  const [sceneBootSettled, setSceneBootSettled] = useState(false);
  const [envBootSettled, setEnvBootSettled] = useState(false);
  const [surfaceBootSettled, setSurfaceBootSettled] = useState(false);
  // Safety net: if something stalls without ever resolving or rejecting
  // (e.g. a request that neither completes nor fires an error event), don't
  // leave the player staring at the boot overlay forever.
  const [bootTimedOut, setBootTimedOut] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setBootTimedOut(true), 12000);
    return () => window.clearTimeout(id);
  }, []);
  const bootReady = (sceneBootSettled && envBootSettled && surfaceBootSettled) || bootTimedOut;
  // Keeps the boot overlay mounted for the duration of its own fade-out
  // transition after bootReady flips true, rather than unmounting it
  // instantly and cutting the CSS transition short.
  const [bootOverlayMounted, setBootOverlayMounted] = useState(true);
  useEffect(() => {
    if (!bootReady) return;
    const id = window.setTimeout(() => setBootOverlayMounted(false), 400);
    return () => window.clearTimeout(id);
  }, [bootReady]);

  const sceneEntry = (sceneId && scenes.find((s) => s.id === sceneId)) || null;
  const sceneAppId = sceneEntry?.appId ?? null;
  // Load / swap the selected scene into the live three.js scene graph. Runs
  // after the WebGL setup effect above has populated sceneRef, and re-runs
  // whenever the user picks a different scene.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove any previously loaded model first.
    if (modelRef.current) {
      collisionRef.current?.dispose();
      collisionRef.current = null;
      scene.remove(modelRef.current);
      disposeObject(modelRef.current);
      modelRef.current = null;
    }
    indoorAreasRef.current = [];
    modelBobRef.current = null;
    sceneManifestRef.current = null;
    setSceneManifestBase(null);
    setSceneHooks([]);

    // The owning app is looked up from the merged catalog (see the
    // appCatalog-fetch effect above) rather than stored alongside sceneId
    // itself, so a persisted sceneId from localStorage still resolves once
    // the catalog loads (apps are a packaging unit, not part of the
    // player's saved selection).
    if (!sceneId || !sceneAppId) {
      setSpawnLocations([DEFAULT_SPAWN_LOCATION]);
      setSceneBootSettled(true);
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    let manifestPromise: Promise<SceneManifest>;
    let loadScene: () => Promise<THREE.Object3D>;
    const shownNodes = (gltf: GLTF) => {
      applyNodeVisibility(gltf);
      return gltf.scene;
    };
    const remote = sceneEntry?.remote;
    if (remote) {
      // ASSETS: a level published in Spacify says itself where it goes.
      manifestPromise = Promise.resolve({
        position: remote.position,
        rotation: remote.rotation,
        scale: remote.scale,
      });
      loadScene = () => loadRemoteScene(remote);
    } else if (sceneAppId === USER_SCENE_APP_ID) {
      // EGNA SCENER: an imported .glb is parsed straight from its stored
      // copy and placed as authored (no manifest, so the default spawn).
      manifestPromise = Promise.resolve({});
      loadScene = () =>
        getUserSceneData(sceneId).then((data) => {
          if (!data) throw new Error("imported scene is missing from storage");
          return loader.parseAsync(data, "").then(shownNodes);
        });
    } else {
      const base = sceneDir(sceneAppId, sceneId);
      // Scenes are exported as either a single-file .glb or a .gltf with
      // sibling .bin/texture files; try .glb first (the common case) and
      // fall back to .gltf so both layouts resolve without a manifest flag.
      const loadModel = (ext: "glb" | "gltf") =>
        new Promise<GLTF>((resolve, reject) => {
          loader.load(`${base}/${encodeURIComponent(sceneId)}.${ext}`, resolve, undefined, reject);
        });
      manifestPromise = fetch(`${base}/manifest.json`)
        .then((r) => (r.ok ? (r.json() as Promise<SceneManifest>) : {}))
        .catch(() => ({}) as SceneManifest);
      loadScene = () =>
        loadModel("glb")
          .catch(() => loadModel("gltf"))
          .then(shownNodes);
    }

    manifestPromise.then((ownManifest: SceneManifest) => {
      if (cancelled) return;
      sceneManifestRef.current = ownManifest;
      setSceneManifestBase(ownManifest);
      // SCENPLACERING: the player's override for this scene replaces the
      // manifest's position/rotation/scale (spawn points follow it too).
      const manifest = withTransformOverride(
        ownManifest,
        sceneTransformOverridesRef.current[sceneId],
      );
      setSpawnLocations(resolveSpawnLocations(manifest));
      loadScene()
        .then((model) => {
          if (cancelled) {
            disposeObject(model);
            return;
          }
          applyManifest(model, manifest);
          indoorAreasRef.current = collectIndoorAreas(model);
          // A "Spawn"/"Start" node in the .glb is where the respawn button's
          // default location goes (see src/lib/sceneSpawnNodes.ts).
          setSpawnLocations(sceneSpawnLocations(manifest, model));
          // SKUGGOR: every mesh in the scene casts and receives the sun's
          // shadow — whether any shadow is drawn at all is decided per
          // frame by the light (see shadowsActive in animate()).
          model.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          // NEONACCENT: "-neon" materials take the accent color as tint
          // and emission (intensity 1.00).
          applyNeonAccent(model, neonSettingsRef.current.neonAccentColor);
          // NEONGLÖD: glowing (emissive) materials take the primary neon color.
          applyNeonGlow(
            model,
            neonSettingsRef.current.neonGlowFollow ? neonSettingsRef.current.neonPrimary : null,
          );
          // SWING HOOK: collect every object named "...-hook".
          const hookNames = new Set<string>();
          model.traverse((o) => {
            if (o.name && /-hook$/i.test(o.name)) hookNames.add(o.name);
          });
          setSceneHooks([...hookNames].sort());
          scene.add(model);
          modelRef.current = model;
          const bob = resolveBob(manifest.bob);
          modelBobRef.current = bob ? { base: model.position.clone(), bob } : null;
          setSceneBootSettled(true);
        })
        .catch((err) => {
          console.error(`Failed to load scene "${sceneId}"`, err);
          if (cancelled) return;
          setSceneBootSettled(true);
          // An imported file that passed the header check can still fail
          // to parse (or need an extension three.js can't decode) — say so
          // rather than silently showing an empty scene.
          if (sceneAppId === USER_SCENE_APP_ID) {
            window.alert(t("userScenes.errors.loadFailed"));
          }
        });
    });

    return () => {
      cancelled = true;
    };
    // Keyed on the owning app rather than the whole scenes list, so importing
    // or removing another scene doesn't reload the one on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneId, sceneAppId]);

  // SCENPLACERING: re-place the loaded model when this scene's override
  // changes, without reloading it. Declared after the loader so a scene
  // switch clears sceneManifestRef first (the loader then applies the new
  // scene's override itself).
  const sceneOverrideKey = JSON.stringify(
    (sceneId && sceneTransform.values.sceneTransformOverrides[sceneId]) || null,
  );
  const sceneOverrideKeySeenRef = useRef(sceneOverrideKey);
  useEffect(() => {
    if (sceneOverrideKeySeenRef.current === sceneOverrideKey) return;
    sceneOverrideKeySeenRef.current = sceneOverrideKey;
    const own = sceneManifestRef.current;
    if (!own || !sceneId) return;
    const manifest = withTransformOverride(own, sceneTransformOverridesRef.current[sceneId]);
    const model = modelRef.current;
    if (!model) {
      setSpawnLocations(resolveSpawnLocations(manifest));
      return;
    }
    applyManifest(model, manifest);
    model.updateMatrixWorld(true);
    setSpawnLocations(sceneSpawnLocations(manifest, model));
    indoorAreasRef.current = collectIndoorAreas(model);
    const bob = resolveBob(manifest.bob);
    modelBobRef.current = bob ? { base: model.position.clone(), bob } : null;
    // Collision is built from the model's world geometry: rebuild it lazily.
    collisionRef.current?.dispose();
    collisionRef.current = null;
    sceneTransformRevRef.current += 1;
  }, [sceneOverrideKey, sceneId]);

  // MINI MAP: draw the map (without opening it) when the mini map is on and
  // whenever the scene, its placement or its decorations change. Waits a
  // moment so a scene that just loaded has settled; retries while the model
  // is still loading.
  useEffect(() => {
    if (!sceneMapMiniOn) return;
    let tries = 0;
    let timer = 0;
    const attempt = () => {
      if (!modelRef.current && tries++ < 20) {
        timer = window.setTimeout(attempt, 750);
        return;
      }
      setSceneMapLastSnapshot(renderSceneMapSnapshot());
    };
    timer = window.setTimeout(attempt, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneMapMiniOn, sceneId, sceneOverrideKey, sceneBootSettled, deco.decorations]);

  // Drop a persisted spawn-location selection that no longer exists once the
  // current scene's location list resolves (e.g. after switching scenes, or
  // the manifest's locations/places changed on disk).
  useEffect(() => {
    setSpawnLocationId((cur) =>
      cur && spawnLocations.some((l) => l.id === cur) ? cur : (spawnLocations[0]?.id ?? null),
    );
  }, [spawnLocations]);

  // Load / swap the selected environment's equirectangular skybox as the scene
  // background so it moves correctly with the camera. Re-runs whenever the
  // environment, era, or time-of-day selection changes. With DYGNSBYTE and a
  // day+night pair, both skyboxes load at once (the day one in envTextureRef,
  // the night one in envNightTextureRef) and the render loop picks/blends
  // them by TIMEOFDAY — so the picked time doesn't reload anything there.
  const envLoadTime = envDayNightPair ? null : envTime;
  // The entry, not the list: the list also changes when ASSETS' environments
  // arrive, which must not reload the skybox on screen.
  const envEntry = (envId && environments.find((e) => e.id === envId)) || null;
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const clearSkybox = () => {
      scene.background = null;
      envActiveRef.current = false;
      if (envTextureRef.current) {
        envTextureRef.current.dispose();
        envTextureRef.current = null;
      }
      if (envNightTextureRef.current) {
        envNightTextureRef.current.dispose();
        envNightTextureRef.current = null;
      }
    };

    const times = envDayNightPair ? [DAY_TIME_ID, NIGHT_TIME_ID] : envLoadTime ? [envLoadTime] : [];
    // No environment (or an incomplete/not-yet-resolved selection) → procedural sky dome.
    if (!envId || !envEra || times.length === 0 || !envEntry) {
      clearSkybox();
      setEnvBootSettled(true);
      return;
    }

    let cancelled = false;
    const loadSkybox = (time: string) => {
      const dir = environmentDir(envEntry.appId, envId, envEra, time);
      // A backdrop of ASSETS has its image elsewhere and no manifest file.
      const remote = envEntry.eras
        .find((e) => e.id === envEra)
        ?.times.find((tm) => tm.id === time)?.remote;
      const manifestReady: Promise<EnvManifest> = remote
        ? Promise.resolve({ rotationY: remote.rotationY, timeOfDay: remote.timeOfDay })
        : fetch(`${dir}/manifest.json`)
            .then((r) => (r.ok ? (r.json() as Promise<EnvManifest>) : {}))
            .catch(() => ({}) as EnvManifest);
      return manifestReady.then(
        (manifest) =>
          new Promise<{ tex: THREE.Texture; manifest: EnvManifest }>((resolve, reject) => {
            const image = manifest.image ?? "skybox.png";
            new THREE.TextureLoader().load(
              remote?.url ?? `${dir}/${encodeURIComponent(image)}`,
              (tex) => {
                tex.mapping = THREE.EquirectangularReflectionMapping;
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.userData.envRotY = ((manifest.rotationY ?? 0) * Math.PI) / 180;
                resolve({ tex, manifest });
              },
              undefined,
              reject,
            );
          }),
      );
    };
    const manifestTod = (manifest: EnvManifest) =>
      typeof manifest.timeOfDay === "number" ? ((manifest.timeOfDay % 1) + 1) % 1 : null;

    Promise.allSettled(times.map(loadSkybox)).then((results) => {
      const loaded = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (cancelled || failed) {
        for (const l of loaded) l.tex.dispose();
        if (failed) {
          console.error(
            `Failed to load skybox "${envId}/${envEra}/${times.join("+")}"`,
            failed.reason,
          );
          if (!cancelled) {
            clearSkybox();
            setEnvBootSettled(true);
          }
        }
        return;
      }
      const [main, night] = loaded;
      // Swap in the new textures, disposing whatever was there before.
      if (envTextureRef.current) envTextureRef.current.dispose();
      envTextureRef.current = main.tex;
      if (envNightTextureRef.current) envNightTextureRef.current.dispose();
      envNightTextureRef.current = night?.tex ?? null;
      scene.background = main.tex;
      scene.backgroundRotation.set(0, main.tex.userData.envRotY as number, 0);
      envActiveRef.current = true;
      const skyboxTod = manifestTod(main.manifest);
      envRefTodRef.current = skyboxTod ?? 0.5;
      envNightRefTodRef.current = night ? (manifestTod(night.manifest) ?? 0) : 0;
      // Sync the water/lighting palette to this skybox's time-of-day —
      // unless DYGNSTONING is on, where TIMEOFDAY stays with the daylight
      // engine and tints the skybox instead, or DYGNSBYTE is following
      // TIMEOFDAY with a day+night pair.
      if (!night && skyboxTod !== null && !envDaylightTintOnRef.current && !clockSyncRef.current) {
        setTimeOfDay(skyboxTod);
      }
      setEnvBootSettled(true);
    });

    return () => {
      cancelled = true;
    };
    // envTime is deliberately read through envLoadTime: in a DYGNSBYTE pair
    // the picked time follows TIMEOFDAY and must not reload the skyboxes.
  }, [envId, envEra, envLoadTime, envDayNightPair, envEntry]);

  // Load / swap the selected water-surface reflection photo into the water
  // shader. Re-runs whenever the surface selection changes.
  useEffect(() => {
    const uniforms = waterUniformsRef.current;
    if (!uniforms) return;

    const revert = () => {
      reflBaseRef.current = 0;
      applyReflMix();
      uniforms.uReflTex.value = reflWhiteTexRef.current;
      if (reflTexRef.current) {
        reflTexRef.current.dispose();
        reflTexRef.current = null;
      }
    };

    const surfaceEntry = surfaceId ? surfaces.find((s) => s.id === surfaceId) : null;
    if (!surfaceId || surfaceId === SKYBOX_SURFACE_ID || !surfaceEntry) {
      revert();
      setSurfaceBootSettled(true);
      return;
    }

    let cancelled = false;
    const dir = surfaceDir(surfaceEntry.appId, surfaceId);

    fetch(`${dir}/manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<SurfaceManifest>) : {}))
      .catch(() => ({}) as SurfaceManifest)
      .then((manifest: SurfaceManifest) => {
        if (cancelled) return;
        const image = manifest.image ?? "surface.png";
        new THREE.TextureLoader().load(
          `${dir}/${encodeURIComponent(image)}`,
          (tex) => {
            if (cancelled) {
              tex.dispose();
              return;
            }
            // Mirror horizontally to hide the azimuth seam from atan(); clamp
            // vertically so the horizon/zenith rows don't wrap.
            tex.wrapS = THREE.MirroredRepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = maxAnisoRef.current;
            if (reflTexRef.current) reflTexRef.current.dispose();
            reflTexRef.current = tex;
            uniforms.uReflTex.value = tex;
            reflBaseRef.current =
              typeof manifest.strength === "number"
                ? Math.max(0, Math.min(1, manifest.strength))
                : 0.6;
            applyReflMix();
            setSurfaceBootSettled(true);
          },
          undefined,
          (err) => {
            console.error(`Failed to load surface "${surfaceId}"`, err);
            if (!cancelled) {
              revert();
              setSurfaceBootSettled(true);
            }
          },
        );
      });

    return () => {
      cancelled = true;
    };
  }, [surfaceId, surfaces]);

  // Time-of-day label
  const todLabel = (() => {
    const tod = timeOfDay;
    if (tod < 0.15 || tod > 0.9) return t("tod.night");
    if (tod < 0.3) return t("tod.dawn");
    if (tod < 0.45) return t("tod.morning");
    if (tod < 0.6) return t("tod.midday");
    if (tod < 0.75) return t("tod.afternoon");
    return t("tod.dusk");
  })();

  // Derived interval-session readouts for the bottom HUD's optional
  // elapsed/remaining pill — computed here (rather than inline in the JSX
  // below) to keep that JSX a plain reference to already-resolved values.
  const curIntervalElapsed = intervalProgress * intervalDuration;
  const curIntervalRemaining = Math.max(0, intervalDuration - curIntervalElapsed);
  const totalPlannedDuration =
    intervalSessionType === "fixed" ? intervalCount * intervalDuration : null;
  const totalIntervalRemaining =
    totalPlannedDuration !== null ? Math.max(0, totalPlannedDuration - intervalElapsedTotal) : null;

  // The exact same values/setters the main HUD's settings dialog above uses —
  // shared with the identical clone rendered as the "Inställningar" app
  // inside the virtual phone (see VirtualPhone.tsx's settingsPanelProps prop
  // and SettingsPanel.tsx, which both hosts render unchanged).
  const windControls: WindControls = {
    winds,
    setWinds,
    windWavesOn,
    setWindWavesOn,
    windWaveStrength,
    setWindWaveStrength,
    windSwayOn,
    setWindSwayOn,
    windSwayStrength,
    setWindSwayStrength,
    windCurrentOn,
    setWindCurrentOn,
    windCurrentStrength,
    setWindCurrentStrength,
    windSoundOn,
    setWindSoundOn,
    windSoundVolume,
    setWindSoundVolume,
    windSoundSource,
    setWindSoundSource,
    windSounds: appSounds,
    windAltitudeAudioOn,
    setWindAltitudeAudioOn,
    windUnderwaterOn,
    setWindUnderwaterOn,
    windUnderwaterLevel,
    setWindUnderwaterLevel,
    windSoundSpeed,
    setWindSoundSpeed,
    windSoundPitch,
    setWindSoundPitch,
    windKeepWaterSound,
    setWindKeepWaterSound,
    getViewBearing: getWindViewBearing,
  };
  const settingsPanelProps: SettingsPanelProps = {
    viewAspect,
    setViewAspect,
    resetViewAspect,
    viewUiMode,
    setViewUiMode,
    wind: windControls,
    restoreCameraPosition,
    resetToDefaults,
    savedPresets,
    exportSettingsFile,
    importSettingsFile,
    savePresetAs,
    loadSavedPreset,
    deleteSavedPreset,
    savedStates,
    exportStateFile,
    importStateFile,
    saveStateAs,
    loadSavedStateById,
    deleteSavedState,
    auditTrail,
    nameAuditEntry: nameAuditSnapshot,
    loadAuditEntry: loadAuditSnapshot,
    exportAuditTrail: exportAuditHistory,
    exportLibraryFile,
    importLibraryFile,
    buildBathLink,
    waveAmp,
    setWaveAmp,
    waveSpeed,
    setWaveSpeed,
    waveFreq,
    setWaveFreq,
    waveTravel,
    setWaveTravel,
    heightOffset,
    setHeightOffset,
    submergeAmp,
    setSubmergeAmp,
    floatLift,
    setFloatLift,
    waveAnticipation,
    setWaveAnticipation,
    driftWorldRef,
    driftDisplayRef,
    setDriftStick,
    swayWorldRef,
    swayDisplayRef,
    setSwayStick,
    setStickBearing,
    swayAmp,
    setSwayAmp,
    swaySpeed,
    setSwaySpeed,
    swayBias,
    setSwayBias,
    surgeWorldRef,
    setSurgeBearing,
    surgeAmp,
    setSurgeAmp,
    surgeSpeed,
    setSurgeSpeed,
    surgeRotationMode,
    setSurgeRotationMode,
    surgeRotationSpeed,
    setSurgeRotationSpeed,
    openDrift,
    streamify,
    airResistance,
    playerV2,
    cameraViews,
    backdrop3d,
    sceneTransform,
    sceneManifestBase,
    collision,
    whirlpoolClear,
    sceneMap,
    onOpenSceneMap: openSceneMap,
    roaming,
    gamepad,
    voice,
    pip,
    theremin,
    synth,
    chords,
    hum,
    bodymin,
    buoyAmp,
    setBuoyAmp,
    bobSpeed,
    setBobSpeed,
    regularWaves,
    setRegularWaves,
    realisticWaves,
    setRealisticWaves,
    dyingWave,
    setDyingWave,
    dyingWaveAmp,
    setDyingWaveAmp,
    dyingWaveSpeed,
    setDyingWaveSpeed,
    swellAmp,
    setSwellAmp,
    swellSpeed,
    setSwellSpeed,
    randomizeWaves,
    setRandomizeWaves,
    wavePreset,
    applyWavePreset,
    regularCross,
    setRegularCross,
    standingWaves,
    setStandingWaves,
    sloshWaves,
    setSloshWaves,
    regularPeriod,
    setRegularPeriod,
    wavePeak,
    setWavePeak,
    trochoid,
    setTrochoid,
    heaveSkew,
    setHeaveSkew,
    waveHighQuality,
    setWaveHighQuality,
    waveDir,
    setWaveDir,
    cameraMode,
    setCameraMode,
    cycleCameraMode,
    noclipSpeed,
    setNoclipSpeed,
    noclipFallRiseSpeed,
    setNoclipFallRiseSpeed,
    noclipVertEaseTime,
    setNoclipVertEaseTime,
    bodyflightAirflow,
    setBodyflightAirflow,
    bodyflightGravity,
    setBodyflightGravity,
    bodyflightHoverHeight,
    setBodyflightHoverHeight,
    noclipAutoAlternateOn,
    setNoclipAutoAlternateOn,
    noclipAutoAlternateInterval,
    setNoclipAutoAlternateInterval,
    swingPositionY,
    setSwingPositionY,
    swingIntensity,
    setSwingIntensity,
    swingSpeed,
    setSwingSpeed,
    swingForwardAngle,
    setSwingForwardAngle: setSwingForwardAngleUi,
    swingBackwardAngle,
    setSwingBackwardAngle: setSwingBackwardAngleUi,
    swingLeftAngle,
    setSwingLeftAngle: setSwingLeftAngleUi,
    swingRightAngle,
    setSwingRightAngle: setSwingRightAngleUi,
    swingForwardPace,
    setSwingForwardPace: setSwingForwardPaceUi,
    swingBackwardPace,
    setSwingBackwardPace: setSwingBackwardPaceUi,
    swingLeftPace,
    setSwingLeftPace: setSwingLeftPaceUi,
    swingRightPace,
    setSwingRightPace: setSwingRightPaceUi,
    swingMirror,
    setSwingMirror,
    swingCameraTilt,
    setSwingCameraTilt,
    swingXFactor,
    setSwingXFactor,
    swingHeight,
    setSwingHeight,
    swingKeepSpeed,
    setSwingKeepSpeedOn,
    swingPreset,
    applySwingPreset,
    cycleSwingPreset,
    swingYWaveform,
    setSwingYWaveform,
    cycleSwingYWaveform,
    swingHook,
    setSwingHook,
    sceneHooks,
    swingCordColor,
    setSwingCordColor,
    swingCordThickness,
    setSwingCordThickness,
    swingCordSoftness,
    setSwingCordSoftness,
    freakOutOn,
    setFreakOutOn,
    freakOutSwingAxis,
    setFreakOutSwingAxis,
    freakOutSwingAngle,
    setFreakOutSwingAngle,
    freakOutSwingAxis2,
    setFreakOutSwingAxis2,
    freakOutSwingAngle2,
    setFreakOutSwingAngle2,
    freakOutSwingSpeed,
    setFreakOutSwingSpeed,
    freakOutSwingLength,
    setFreakOutSwingLength,
    freakOutRingRadius,
    setFreakOutRingRadius,
    freakOutRotationOn,
    setFreakOutRotationOn,
    freakOutRotationAxis,
    setFreakOutRotationAxis,
    freakOutRotationSpeed,
    setFreakOutRotationSpeed,
    freakOutRotationPeakSpeed,
    setFreakOutRotationPeakSpeed,
    freakOutRotationRecovery,
    setFreakOutRotationRecovery,
    freakOutRotationOscillate,
    setFreakOutRotationOscillate,
    freakOutRotationOscillateSpeed,
    setFreakOutRotationOscillateSpeed,
    freakOutRotationOscillateEveryOther,
    setFreakOutRotationOscillateEveryOther,
    freakOutRotationKickOn,
    setFreakOutRotationKickOn,
    freakOutRotationKick,
    setFreakOutRotationKick,
    freakOutFloatYOffset,
    setFreakOutFloatYOffset,
    freakOutOverlayOn,
    setFreakOutOverlayOn,
    freakOutRotationDirection,
    setFreakOutRotationDirection,
    freakOutViewFixedHeading,
    setFreakOutViewFixedHeading,
    freakOutShowArm,
    setFreakOutShowArm,
    freakOutShowFrame,
    setFreakOutShowFrame,
    freakOutShowTopRing,
    setFreakOutShowTopRing,
    freakOutShowHub,
    setFreakOutShowHub,
    freakOutRingLevel,
    setFreakOutRingLevel,
    freakOutSeatsOn,
    setFreakOutSeatsOn,
    freakOutSeatCount,
    setFreakOutSeatCount,
    freakOutCameraSeat,
    setFreakOutCameraSeat,
    freakOutSeatPostLength,
    setFreakOutSeatPostLength,
    freakOutSeatColor,
    setFreakOutSeatColor,
    freakOutRingColor,
    setFreakOutRingColor,
    freakOutPostColor,
    setFreakOutPostColor,
    freakOutArmColor,
    setFreakOutArmColor,
    freakOutFrameColor,
    setFreakOutFrameColor,
    tornadoOn,
    setTornadoOn,
    tornadoRadius,
    setTornadoRadius,
    tornadoSpeed,
    setTornadoSpeed,
    tornadoDirection,
    setTornadoDirection,
    tornadoOpening,
    setTornadoOpening,
    tornadoCenterDepth,
    setTornadoCenterDepth,
    tornadoCameraBehavior,
    setTornadoCameraBehavior,
    tornadoCenterLift,
    setTornadoCenterLift,
    tornadoAutoResetOn,
    setTornadoAutoResetOn,
    tornadoAutoResetDelay,
    setTornadoAutoResetDelay,
    resetWhirlpoolCycle,
    tornadoFollowCenter,
    setTornadoFollowCenter,
    tornadoCloudOn,
    setTornadoCloudOn,
    tornadoCloudYOffset,
    setTornadoCloudYOffset,
    tornadoSequenceOn,
    setTornadoSequenceOn,
    tornadoSequenceDragSpeed,
    setTornadoSequenceDragSpeed,
    tornadoSequenceDragDuration,
    setTornadoSequenceDragDuration,
    tornadoSequenceStayDuration,
    setTornadoSequenceStayDuration,
    tornadoSequenceExitMode,
    setTornadoSequenceExitMode,
    tornadoSequenceExitSpeed,
    setTornadoSequenceExitSpeed,
    tornadoSequenceLiftHeight,
    setTornadoSequenceLiftHeight,
    tornadoSequencePauseDuration,
    setTornadoSequencePauseDuration,
    intervalSessionOn,
    setIntervalSessionOn,
    intervalDuration,
    setIntervalDuration,
    intervalSessionType,
    setIntervalSessionType,
    intervalCount,
    setIntervalCount,
    intervalShowStats,
    setIntervalShowStats,
    intervalIncludeFloat,
    setIntervalIncludeFloat,
    intervalIncludeSwing,
    setIntervalIncludeSwing,
    camOffX,
    setCamOffX,
    camOffY,
    setCamOffY,
    camOffZ,
    setCamOffZ,
    camFov,
    setCamFov,
    camNear,
    setCamNear,
    camFar,
    setCamFar,
    leanEnabled,
    setLeanEnabled,
    gogglesOn,
    setGogglesOn,
    gogglesBlur,
    setGogglesBlur,
    gogglesLoop,
    setGogglesLoop,
    gogglesIntensity,
    setGogglesIntensity,
    gogglesFpsCap,
    setGogglesFpsCap,
    hoodOn,
    setHoodOn,
    hoodLayer1Details,
    setHoodLayer1Details,
    hoodHeight,
    setHoodHeight,
    hoodOpening,
    setHoodOpening,
    hoodColor,
    setHoodColor,
    hoodMetallic,
    setHoodMetallic,
    hoodMotion,
    setHoodMotion,
    hoodLowerOn,
    setHoodLowerOn,
    hoodLowerHeight,
    setHoodLowerHeight,
    hoodZipperOn,
    setHoodZipperOn,
    hoodWaterOn,
    setHoodWaterOn,
    hoodWaterLevel,
    setHoodWaterLevel,
    hoodOpeningWidth,
    setHoodOpeningWidth,
    hoodDrop,
    setHoodDrop,
    hoodWeight,
    setHoodWeight,
    hoodWrinkles,
    setHoodWrinkles,
    hoodDarkness,
    setHoodDarkness,
    hoodRoundness,
    setHoodRoundness,
    hoodStyle,
    setHoodStyle,
    hoodPuffSize,
    setHoodPuffSize,
    hoodPuffHeight,
    setHoodPuffHeight,
    hoodCuffOn,
    setHoodCuffOn,
    hoodCuffHeight,
    setHoodCuffHeight,
    hoodCuffSize,
    hoodDripAmount,
    hoodDripGrow,
    hoodReal3d,
    hoodMeshResolution,
    hoodSeparate,
    hoodWaterTint,
    hoodDripping,
    hoodPullBack,
    hoodNeckBack,
    hoodLengthOn,
    hoodLength,
    hoodPuff3d,
    hoodLayer1On,
    hoodFloatThreshold,
    hoodRotateHead,
    hoodSuitColor,
    hoodSuitLeg,
    hoodClothesBuoyancy,
    hoodZipperOpen,
    hoodFloating,
    hoodTopPart,
    hoodCollarUp,
    hoodViewShadow,
    hoodCuffCustom,
    hoodCuffColor,
    hoodCuffMetallic,
    hoodCuffMaterial,
    hoodHanging,
    hoodWaterCalm,
    hoodCuffTop,
    hoodZipperFixed,
    hoodZipperPullOut,
    hoodReflectLight,
    hoodPuffThickness,
    hoodPuffInflate,
    setHoodCuffSize,
    setHoodDripAmount,
    setHoodDripGrow,
    setHoodReal3d,
    setHoodMeshResolution,
    setHoodSeparate,
    setHoodWaterTint,
    setHoodDripping,
    setHoodPullBack,
    setHoodNeckBack,
    setHoodLengthOn,
    setHoodLength,
    setHoodPuff3d,
    setHoodLayer1On,
    setHoodFloatThreshold,
    setHoodRotateHead,
    setHoodSuitColor,
    setHoodSuitLeg,
    setHoodClothesBuoyancy,
    setHoodZipperOpen,
    setHoodFloating,
    setHoodTopPart,
    setHoodCollarUp,
    setHoodViewShadow,
    setHoodCuffCustom,
    setHoodCuffColor,
    setHoodCuffMetallic,
    setHoodCuffMaterial,
    setHoodHanging,
    setHoodWaterCalm,
    setHoodCuffTop,
    setHoodZipperFixed,
    setHoodZipperPullOut,
    setHoodReflectLight,
    setHoodPuffThickness,
    setHoodPuffInflate,
    hoodExtraLayers,
    setHoodExtraLayers,
    targetFps,
    setTargetFps,
    resolutionScale,
    setResolutionScale,
    lowGraphicsMode,
    setLowGraphicsMode,
    chromaticAberrationOn,
    setChromaticAberrationOn,
    chromaticAberrationAmount,
    setChromaticAberrationAmount,
    betterLightingOn,
    setBetterLightingOn,
    lightingReflStrength,
    setLightingReflStrength,
    shadowsOn,
    setShadowsOn,
    retro,
    analogTv,
    waveShape,
    waterGlowOn,
    setWaterGlowOn,
    waterGlowColor,
    setWaterGlowColor,
    waterGlowStrength,
    setWaterGlowStrength,
    waterGlowEveningOnly,
    setWaterGlowEveningOnly,
    envDaylightTintOn,
    setEnvDaylightTintOn,
    envDaylightTintStrength,
    setEnvDaylightTintStrength,
    envDayNightAutoOn,
    setEnvDayNightAutoOn,
    envSunTintOn,
    setEnvSunTintOn,
    snow,
    rain,
    confetti,
    fireworks,
    neon,
    aurora,
    underwaterFog,
    wakeLock,
    setWakeLock,
    waterColorIdx,
    setWaterColorIdx,
    customWaterTypes,
    setCustomWaterTypes,
    waterMaterialTintColor,
    setWaterMaterialTintColor,
    waterMaterialTintOpacity,
    setWaterMaterialTintOpacity,
    waterColorAlpha,
    setWaterColorAlpha,
    waveBgCustomColor,
    setWaveBgCustomColor,
    waveBgOpacity,
    setWaveBgOpacity,
    foamAmount,
    setFoamAmount,
    foamCoverage,
    setFoamCoverage,
    foamScale,
    setFoamScale,
    foamColor,
    setFoamColor,
    detailWaves,
    setDetailWaves,
    detailScale,
    setDetailScale,
    surfaces,
    surfaceId,
    setSurfaceId,
    cycleSurface,
    reflStrength,
    setReflStrength,
    sphereMaterial,
    setSphereMaterial,
    waterCloudsOn,
    setWaterCloudsOn,
    sphereStrength,
    setSphereStrength,
    raytracedMaterial,
    setRaytracedMaterial,
    raytracedStrength,
    setRaytracedStrength,
    waterOpacity,
    setWaterOpacity,
    waterHue,
    setWaterHue,
    waterSat,
    setWaterSat,
    waterBright,
    setWaterBright,
    surfBright,
    setSurfBright,
    surfSat,
    setSurfSat,
    turbidity,
    setTurbidity,
    bottomIdx,
    setBottomIdx,
    bottomColor,
    setBottomColor,
    floorDepth,
    setFloorDepth,
    floorTexture,
    setFloorTexture,
    floorLighting,
    setFloorLighting,
    floorCloudsAnimated,
    setFloorCloudsAnimated,
    depthSineOn,
    setDepthSineOn,
    depthSineAmp,
    setDepthSineAmp,
    depthSineFreq,
    setDepthSineFreq,
    depthSineSpeed,
    setDepthSineSpeed,
    depthSineInterval,
    setDepthSineInterval,
    depthSinePeak,
    setDepthSinePeak,
    depthSineWaveform,
    setDepthSineWaveform,
    cycleDepthSineWaveform,
    depthDriftSpeed,
    setDepthDriftSpeed: setDepthDriftSpeedUser,
    depthDriftSineOn,
    setDepthDriftSineOn,
    depthDriftSineAmp,
    setDepthDriftSineAmp,
    depthDriftSineSpeed,
    setDepthDriftSineSpeed,
    depthDriftSinePhase,
    setDepthDriftSinePhase,
    hideWater,
    setHideWater,
    causticsOn,
    setCausticsOn,
    todLabel,
    setTimeOfDay,
    clockOn,
    setClockOn,
    midCloudsOn,
    setMidCloudsOn,
    midCloudsHeight,
    setMidCloudsHeight,
    skyCloudsOn,
    setSkyCloudsOn,
    skyCloudsAltitude,
    setSkyCloudsAltitude,
    clouds3d,
    bottomCloudsScale,
    setBottomCloudsScale,
    skyCloudsScale,
    setSkyCloudsScale,
    cloudFadeSpeed,
    setCloudFadeSpeed,
    skyPuffsOn,
    setSkyPuffsOn,
    skyPuffsCount,
    setSkyPuffsCount,
    skyPuffsSize,
    setSkyPuffsSize,
    skyPuffsFreq,
    setSkyPuffsFreq,
    skyPuffsOpacity,
    setSkyPuffsOpacity,
    worldBoundaryOn,
    setWorldBoundaryOn,
    worldBoundarySize,
    setWorldBoundarySize,
    worldBoundaryHeight,
    setWorldBoundaryHeight,
    worldBoundaryYExtend,
    setWorldBoundaryYExtend,
    waterFullWorld,
    setWaterFullWorld,
    surfaceArea,
    setSurfaceArea,
    torusRingsOn,
    setTorusRingsOn,
    torusRadius,
    setTorusRadius,
    torusTube,
    setTorusTube,
    torusScale,
    setTorusScale,
    torusOpacity,
    setTorusOpacity,
    torusTextureIdx,
    setTorusTextureIdx,
    torusCellSize,
    setTorusCellSize,
    torusVerticalSpacing,
    setTorusVerticalSpacing,
    torusVerticalCount,
    setTorusVerticalCount,
    torusViewDistance,
    setTorusViewDistance,
    torusFadeDistance,
    setTorusFadeDistance,
    assets: assetsControls,
    scenes,
    sceneId,
    setSceneId,
    cycleScene,
    decorations: deco.controls,
    userSceneIds: (userScenes ?? []).map((u) => u.id),
    userSceneBusy,
    pickUserSceneFile,
    deleteUserScene: (id: string) => void deleteUserScene(id),
    spawnLocations,
    spawnLocationId,
    setSpawnLocationId,
    cycleSpawnLocation,
    environments,
    curEnv,
    applyEnv,
    cycleEnv,
    curEra,
    applyEra,
    cycleEra,
    curTime,
    setEnvTime: selectEnvTime,
    cycleTime,
    backdropIdx,
    setBackdropIdx,
    liveMode,
    setLiveMode,
    audioOn,
    setAudioOn,
    audioVol,
    setAudioVol,
    audioSyncSpeed,
    setAudioSyncSpeed,
    audioSpatial,
    setAudioSpatial,
    waterSoundIdx,
    setWaterSoundIdx,
    waterSounds: allWaterSounds,
    apps: userScenes?.length
      ? [...apps, { id: USER_SCENE_APP_ID, name: t("userScenes.appName") }]
      : apps,
    savedSceneryPresets,
    appSceneryPresets,
    saveSceneryPresetAs,
    loadSceneryPreset,
    deleteSceneryPreset,
  };

  // JUMP: noclip's vertical mode slider condenses FRITT FALL/OMVÄND STIGNING/
  // "neither" into a single tri-state control (see VerticalModeSlider) — this
  // is just a two-way mirror between that tri-state and the pair of booleans
  // the physics loop and the older pill buttons both still read/write.
  const noclipVerticalMode: VerticalMode = noclipFreeFallOn
    ? "fall"
    : noclipReverseRiseOn
      ? "rise"
      : "still";
  const setNoclipVerticalMode = (m: VerticalMode) => {
    setNoclipAutoAlternateOn(false);
    setNoclipFreeFallOn(m === "fall");
    setNoclipReverseRiseOn(m === "rise");
  };

  // VOICE (apps/voice): every persisted setting as a voice target (labels in
  // the app's language and English, ranges from the settings rows), the
  // command list, and the handler the recognizer's phrases go through. The
  // handler is replaced after every render so it sees the current state.
  const voiceRegistry = useMemo(() => createVoiceRegistry(), []);
  const voiceSettingsResolver = useMemo(() => {
    const en = i18n.getFixedT("en");
    return new SettingResolver(
      buildSettingTargets({
        defaults: DEFAULTS as unknown as Record<string, unknown>,
        catalog: SETTING_CATALOG,
        labels: (k) => [t(k), en(k)].filter((l) => l && l !== k),
        extreme: extremeLimits,
      }),
    );
  }, [t, i18n, extremeLimits]);
  // GENVÄGAR (apps/shortcuts): main view shortcuts to any setting. The same
  // targets as voice (every persisted setting with its label, range and
  // options) plus the settings rows by label, so a long-pressed row finds
  // its key. The tray reads the live settings and writes through
  // applySettingsPatch, like voice does.
  const shortcutsAppOn = useAppEnabled(appFlags, "shortcuts");
  const shortcutsState = useShortcutsState();
  shortcutsStore.resolver = useMemo(
    () =>
      createShortcutResolver({
        targets: voiceSettingsResolver.targets.map((tg) => ({
          key: tg.key,
          kind: tg.kind,
          label: tg.label,
          min: tg.min,
          max: tg.max,
          hardMax: tg.hardMax,
          step: tg.step,
          int: tg.int,
          options: tg.options?.map((o) => o.value),
        })),
        rows: SETTING_CATALOG,
        translate: (k) => t(k),
        groupOf: (key) => {
          const owner = appRegistry.ownerOfSetting(key);
          return owner ? appRegistry.get(owner)?.manifest.settingsGroup : undefined;
        },
      }),
    [voiceSettingsResolver, t],
  );
  useEffect(() => {
    shortcutsStore.onEnterEdit = () => {
      setSettingsOpen(false);
      setWindPanelOpen(false);
    };
  });
  useEffect(() => {
    if (!shortcutsAppOn) shortcutsStore.setEditing(false);
  }, [shortcutsAppOn]);
  const shortcutRowGroups = [
    ...new Set(shortcutsState.config.shortcuts.flatMap((sc) => (sc.row ? [sc.row.group] : []))),
  ] as SettingsGroupId[];
  const shortcutVisibility: VisibilityContext | null =
    shortcutsAppOn && (shortcutsState.config.shortcuts.length || shortcutsState.editing)
      ? {
          values: buildPersistedSnapshot() as unknown as Record<string, unknown>,
          cameraMode,
          modeOfKey: (key) => {
            const owner = appRegistry.ownerOfSetting(key);
            if (!owner || appRegistry.get(owner)?.manifest.kind !== "camera-mode") return undefined;
            return (Object.entries(MODE_APP_ID) as [CameraMode, string][]).find(
              ([, id]) => id === owner,
            )?.[0];
          },
          appOnForKey: (key) => {
            const owner = appRegistry.ownerOfSetting(key);
            return !owner || appFlags.isEnabled(owner);
          },
        }
      : null;

  useEffect(() => {
    voiceBus.setVocabulary({
      commands: voiceRegistry.commands.map((c) => ({ id: c.id, phrases: c.phrases })),
      settings: voiceSettingsResolver.targets.map((s) => ({
        key: s.key,
        label: s.label,
        kind: s.kind,
        names: s.names.map((n) => n.join(" ")),
      })),
    });
  }, [voiceRegistry, voiceSettingsResolver]);
  const runVoiceAction = (a: VoiceAction) => {
    const wrap = (deg: number) => ((deg % 360) + 360) % 360;
    switch (a.type) {
      case "mode":
        if (!intervalSessionOn) setCameraMode(a.mode);
        break;
      case "whirlpool":
        // The water whirlpool opens while swinging with TORNADO on.
        if (a.on && !intervalSessionOn) setCameraMode("swing");
        setTornadoOn(a.on);
        break;
      case "vertical":
        if (a.dir !== "stop" && cameraMode !== "noclip" && !intervalSessionOn)
          setCameraMode("noclip");
        setNoclipVerticalMode(a.dir === "up" ? "rise" : a.dir === "down" ? "fall" : "still");
        break;
      case "direction": {
        const current =
          a.target === "sway"
            ? worldXZBearing(swayWorldRef.current.x, swayWorldRef.current.z)
            : waveDir;
        // The camera's forward as a world bearing (see worldXZToPad).
        const yaw = yawRef.current;
        const viewBearing = worldXZBearing(-Math.sin(yaw), -Math.cos(yaw));
        const deg = wrap(
          a.bearing !== undefined
            ? a.bearing
            : a.view !== undefined
              ? viewBearing + a.view
              : current + (a.turn ?? 0),
        );
        if (a.target === "sway") setStickBearing(swayWorldRef, swayDisplayRef, setSwayStick, deg);
        else setWaveDir(deg);
        break;
      }
      case "settings":
        setSettingsOpen(a.open);
        break;
      case "cycleMode":
        if (!intervalSessionOn) cycleCameraMode(a.dir);
        break;
      case "listen":
        voiceBus.setAsleep(!a.awake);
        break;
      case "help":
        voice.setters.voiceDebug(a.open);
        break;
    }
  };
  // VOICE → INTERPRETER: the on-device LLM, acting through the app's
  // internal tools (apps/voice/llm/VoiceToolbox.ts), as an option next to
  // the rules above. It never runs while the interpreter is "rules".
  const voiceLlm = useMemo(() => new LlmInterpreter(onDeviceLlm), []);
  useEffect(() => {
    const voiceContext = (): VoiceContext => {
      const snapshot = buildPersistedSnapshot() as unknown as Record<string, unknown>;
      return {
        get: (k) => snapshot[k],
        settings: voiceSettingsResolver,
        stepScale: voice.values.voiceStepScale,
      };
    };
    const llmOn = voiceAppOn && voice.values.voiceInterpreter !== "rules";
    voiceBus.setHandler({
      match: (alternatives) => {
        if (!voiceAppOn) return null;
        return voiceRegistry.match(alternatives, voiceContext(), {
          threshold: voice.values.voiceMatchThreshold,
          asleep: voiceBus.get().asleep,
        });
      },
      interpret: llmOn
        ? (text) => voiceLlm.interpret(text, voiceContext(), voice.values.voiceLlmTimeoutMs)
        : undefined,
      llmFirst: voice.values.voiceInterpreter === "llm",
      llmReady: () => onDeviceLlm.isReady(),
      run: (match) => {
        if (match.outcome.patch) applySettingsPatch(match.outcome.patch as Partial<Persisted>);
        for (const a of match.outcome.actions ?? []) runVoiceAction(a);
      },
    });
  });
  useEffect(() => () => voiceBus.setHandler(null), []);

  // STRÖM/HÖJD/SVAJ/VÅGRIKT — every on-screen joystick except NAV and LOOK —
  // also rendered inside the "Fjärrkontroll" app in the bathOS phone (see
  // VirtualPhone.tsx), in addition to STRÖM/SVAJ/VÅGRIKT's own spot on the
  // main HUD below (HÖJD, noclip's vertical stick, lives only in the app).
  // Built once here so both hosts share the exact same state/handlers —
  // there's only one drift direction, one sway direction, one wave direction.
  const remoteControllerProps: RemoteControllerProps = {
    cameraMode,
    driftStick,
    onDriftChange: (v) => {
      setDriftStick(v);
      driftDisplayRef.current = v;
      driftWorldRef.current = padToWorldXZ(v.x, v.y, yawRef.current);
    },
    vertStick,
    onVertChange: setVertStick,
    noclipDriftStick,
    onNoclipDriftChange: (v) => {
      setNoclipDriftStick(v);
      noclipDriftDisplayRef.current = v;
      noclipDriftWorldRef.current = padToWorldXZ(v.x, v.y, yawRef.current);
    },
    noclipFreeFallOn,
    setNoclipFreeFallOn,
    noclipReverseRiseOn,
    setNoclipReverseRiseOn,
    noclipAutoAlternateOn,
    setNoclipAutoAlternateOn,
    swayStick,
    onSwayChange: (v) => {
      setSwayStick(v);
      swayDisplayRef.current = v;
      swayWorldRef.current = padToWorldXZ(v.x, v.y, yawRef.current);
      if (syncWaveWithSway) {
        setWaveDir(worldXZBearing(swayWorldRef.current.x, swayWorldRef.current.z));
      }
    },
    waveDirStick,
    onWaveDirChange: (v) => {
      setWaveDirStick(v);
      waveDirDisplayRef.current = v;
      const m = Math.hypot(v.x, v.y);
      if (m > 0.15) {
        const world = padToWorldXZ(v.x, v.y, yawRef.current);
        const deg = worldXZBearing(world.x, world.z);
        setWaveDir(((deg % 360) + 360) % 360);
      }
    },
    depthDriftSpeed,
    setDepthDriftSpeed: setDepthDriftSpeedUser,
    resetDepthLevel,
    syncWaveWithSway,
    setSyncWaveWithSway,
  };

  const viewAspectStyle = getViewAspectStyle(viewAspect);
  return (
    <>
      <main
        data-pip-root=""
        data-pip={pipActive ?? undefined}
        data-view-aspect={viewAspect}
        className={`overflow-hidden bg-black ${
          viewAspect === "screen"
            ? "relative h-dvh w-screen"
            : "fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        }`}
        style={viewAspectStyle}
      >
        {!envId && BACKDROPS[backdropIdx]?.url && (
          <img
            src={BACKDROPS[backdropIdx].url!}
            alt=""
            aria-hidden="true"
            data-pip-scene=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        )}
        {!envId && BACKDROPS[backdropIdx]?.url && (
          // SOLTONING over the flat backdrop: a sun-colored gradient multiplied
          // in, faded by the render loop as the sun rises/sets.
          <div
            ref={backdropSunTintRef}
            aria-hidden="true"
            data-pip-scene=""
            className="pointer-events-none absolute inset-0 mix-blend-multiply"
            style={{ opacity: 0 }}
          />
        )}
        <div
          ref={mountRef}
          data-pip-scene=""
          data-pip-canvas=""
          className="absolute inset-0 touch-none"
        />
        {/* KAMERAVYER view windows: frames over the pictures drawn in the canvas. */}
        {cameraViewsAppOn && (
          <ViewWindows
            windows={cameraViews.values.camViewWindows}
            setWindows={cameraViews.setters.camViewWindows}
          />
        )}

        {/* Boot overlay — covers the gap between mounting the WebGL canvas and
          the initial scene/skybox/surface (picked up from saved settings)
          actually having loaded, so the player sees a deliberate loading
          state instead of the model/skybox/reflection popping in piecemeal
          against a bare black canvas. Fades out once, permanently — see
          bootReady/bootOverlayMounted above. */}
        {bootOverlayMounted && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute inset-0 z-40 flex items-center justify-center bg-black transition-opacity duration-[400ms] ${
              bootReady ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white/70" />
              <p className="ui-ink-muted text-[10px] font-light tracking-[0.2em]">
                {t("hud.loading")}
              </p>
            </div>
          </div>
        )}

        {/* UNDERVATTENDIS: underwater fog gradient (MILJÖ settings), styled
          from the render loop. Above the 3D canvas, below the goggles
          droplets and every HUD control. */}
        {underwaterFogOn && underwaterFogAppOn && (
          <div
            ref={underwaterFogElRef}
            aria-hidden="true"
            data-pip-scene=""
            className="pointer-events-none absolute inset-0"
          />
        )}

        {/* Optional "swimming goggles" effect — water droplets on the lens,
          plus optional blur (see KAMERA settings tab). Sits directly above
          the 3D canvas and below every HUD element, so it reads as being on
          the camera rather than smearing the on-screen controls. */}
        {gogglesOn && (
          <GogglesOverlay
            blur={gogglesBlur}
            loop={gogglesLoop}
            intensity={gogglesIntensity}
            fpsCap={gogglesFpsCap}
            pitchRef={pitchRef}
            camFovRef={camFovRef}
            underwaterRef={waterUniformsRef}
          />
        )}

        {/* THEREMIN played by touch: fingers on the water play instead of turning the view. */}
        {thereminAppOn && <ThereminTouchSurface values={theremin.values} />}
        {/* ACKORD: the chord now and the next one, while chords play. */}
        {!settingsOpen && <ChordDisplay />}
        {/* NYNNA: the hummed note, and the buttons for a hummed phrase. */}
        {!settingsOpen && <HumDisplay />}
        {/* SYNT: piano keys along the bottom, while the theremin plays. */}
        {synthAppOn && theremin.values.thereminOn && synth.values.synthKeysOn && !settingsOpen && (
          <ScreenKeys base={synth.values.synthKeysBase} />
        )}

        {/* prettier-ignore */}
        <ViewUiLayer mode={viewUiMode}>
      {/* GAMEPAD → DEBUG WINDOW: the pads' raw buttons/sticks and what they drive. */}
      {gamepad.values.gamepadDebug && gamepadAppOn && (
        <GamepadDebugWindow
          appEnabled={gamepadAppOn}
          onClose={() => gamepad.setters.gamepadDebug(false)}
        />
      )}
      {/* VOICE → DEBUG WINDOW: every phrase heard, what it matched, a test box. */}
      {voice.values.voiceDebug && voiceAppOn && (
        <VoiceDebugWindow appEnabled={voiceAppOn} onClose={() => voice.setters.voiceDebug(false)} />
      )}
      {/* VOICE → SHOW WHAT WAS HEARD: the caption with the last phrase. */}
      {voiceAppOn && voice.values.voiceOn && voice.values.voiceTranscriptOn && <VoiceTranscript />}
      {/* ROAMING → DEBUG WINDOW: every incoming Roaming event + live motion state. */}
      {roaming.values.roamingDebug && roamingAppOn && (
        <RoamingDebugWindow
          appEnabled={roamingAppOn}
          settings={roaming.values}
          onClose={() => roaming.setters.roamingDebug(false)}
        />
      )}

      {/* Persistent brand mark — inverted (white), semi-transparent, 24pt,
          12pt margin from the safe-area edge (not the raw screen edge), so
          a notch/status bar or a browser's fullscreen exit-hint bar never
          eats into it. Also kept clear of by the top button row below (see
          its pr-*) instead of the two fighting over the same corner. */}
      <Movable
        id="brand"
        label={t("shortcuts.element.brand")}
        className="pointer-events-none absolute z-30"
        style={{
          top: isFullscreen
            ? "calc(env(safe-area-inset-top, 0px) + 28pt)"
            : "calc(env(safe-area-inset-top, 0px) + 12pt)",
          right: "calc(env(safe-area-inset-right, 0px) + 12pt)",
          width: "24pt",
          height: "24pt",
        }}
      >
        <img
          src={appIconUrl}
          alt="Aquafulness"
          aria-hidden="true"
          className="h-full w-full"
          style={{ filter: "invert(1)", opacity: 0.5 }}
        />
      </Movable>

      {/* Simulated clock — plain text (no button chrome), directly below the
          brand mark above, always up regardless of HUD fade. Tap to open the
          time-travel dialog. Only rendered once simNowLabel is set client-
          side (see simNow's useState above) so the server-rendered markup
          never includes a live time value. Shares the brand mark's safe-area
          top/right offsets (plus the extra fullscreen bump) so the two move
          together. */}
      {!CLOCK_DISABLED_FOR_PERF_TEST && clockOn && simNowLabel && (
        <Movable
          id="clock"
          label={t("shortcuts.element.clock")}
          className="absolute z-30"
          style={{
            top: isFullscreen
              ? "calc(env(safe-area-inset-top, 0px) + 56pt)"
              : "calc(env(safe-area-inset-top, 0px) + 40pt)",
            right: "calc(env(safe-area-inset-right, 0px) + 12pt)",
          }}
        >
          <button
            onClick={() => setTimeTravelOpen(true)}
            className="text-right text-[10px] font-light tabular-nums ui-ink-faint transition ui-press-ink"
            aria-label={t("hud.timeTravelOpenAria")}
            title={t("hud.timeTravelOpenAria")}
          >
            {simNowLabel}
          </button>
        </Movable>
      )}

      {!CLOCK_DISABLED_FOR_PERF_TEST && clockOn && uiVisible && simNow && (
        <Movable
          id="clock:timeline"
          label={t("shortcuts.element.timeline")}
          className="absolute bottom-0 left-0 right-0 z-30 max-w-full"
        >
          <TimeTimeline
            date={simNow}
            liveColor={dayNightLiveColor}
            recordedColor={dayNightTimelineColor}
            onOpen={() => setTimeTravelOpen(true)}
            onSeek={(minute) => {
              const date = simulatedDate(timeTravelBaseMs, timeTravelSetAtMs, dayNightClockSpeed);
              setTimeTravelBaseMs(seekLocalMinute(date, minute).getTime());
              setTimeTravelSetAtMs(Date.now());
            }}
          />
        </Movable>
      )}

      {/* Only mounted while open, so its hooks don't run on every one of
          this large component's re-renders while the dialog is closed
          (i.e. almost always). */}
      {/* KARTA MINI MAP: a small map window on the main view, centered on
          the player; tap it for the full map. Movable like every element. */}
      {sceneMapMiniOn && !settingsOpen && (
        <Movable
          id="hud:minimap"
          label={t("dial.env.sceneMapMini")}
          className="pointer-events-none absolute left-[calc(env(safe-area-inset-left,0px)+1rem)] top-[calc(env(safe-area-inset-top,0px)+5rem)] z-20"
        >
          <SceneMiniMap
            snapshot={sceneMapLastSnapshot}
            spawns={spawnLocations}
            getPlayer={getSceneMapPlayer}
            sizePx={SCENE_MAP_MINI_PX[pickOption(SCENE_MAP_MINI_SIZES, sceneMap.values.sceneMapMiniSize, "medium")]}
            rangeM={miniRange(sceneMap.values.sceneMapMiniRange)}
            headingUp={sceneMap.values.sceneMapMiniHeadingUp}
            round={sceneMap.values.sceneMapMiniShape !== "square"}
            onOpen={openSceneMap}
          />
        </Movable>
      )}
      {sceneMapAppOn && sceneMapSnapshot && (
        <SceneMapOverlay
          snapshot={sceneMapSnapshot}
          sceneName={sceneId ? (scenes.find((s) => s.id === sceneId)?.name ?? sceneId) : null}
          spawns={spawnLocations}
          confirm={sceneMap.values.sceneMapConfirm}
          getPlayer={getSceneMapPlayer}
          onMove={moveWithSceneMap}
          onRedraw={drawSceneMap}
          onClose={() => setSceneMapSnapshot(null)}
        />
      )}
      {!CLOCK_DISABLED_FOR_PERF_TEST && clockOn && timeTravelOpen && (
        <TimeTravelDialog
          open={timeTravelOpen}
          onClose={() => setTimeTravelOpen(false)}
          timeTravelBaseMs={timeTravelBaseMs}
          timeTravelSetAtMs={timeTravelSetAtMs}
          onTravel={(targetMs) => {
            setTimeTravelBaseMs(targetMs);
            setTimeTravelSetAtMs(Date.now());
          }}
          onReturnToNow={() => {
            setTimeTravelBaseMs(null);
            setTimeTravelSetAtMs(null);
            setDayNightClockSpeed(1);
          }}
          timeSeasonalSync={timeSeasonalSync}
          onSeasonalSyncChange={setTimeSeasonalSync}
          speed={dayNightClockSpeed}
          onSpeedChange={(speed) => {
            const now = Date.now();
            setTimeTravelBaseMs(
              simulatedDate(timeTravelBaseMs, timeTravelSetAtMs, dayNightClockSpeed).getTime(),
            );
            setTimeTravelSetAtMs(now);
            setDayNightClockSpeed(speed);
          }}
          timelineColor={dayNightTimelineColor}
          onTimelineColorChange={setDayNightTimelineColor}
          liveColor={dayNightLiveColor}
          onLiveColorChange={setDayNightLiveColor}
        />
      )}

      {/* Offline indicator — stays up regardless of HUD fade so it's never
          mistaken for a stall; only cached scenes/environments/surfaces are
          available while it's shown. */}
      {!online && (
        <div
          className="pointer-events-none absolute left-1/2 top-[12pt] z-30 -translate-x-1/2 rounded-full border ui-line-2 ui-surface px-3 py-1 text-[10px] font-light tracking-[0.2em] ui-ink backdrop-blur-md"
          role="status"
        >
          {t("hud.offline")}
        </div>
      )}

      {/* Fake live-broadcast overlay — hidden by default, toggled via LIVE dial. */}
      {liveMode && <LiveBroadcast />}

      {/* DEKORATIONER placement bar — outside the fading HUD so it stays up
          while the gizmo is used. */}
      {deco.controls.placing && !settingsOpen && <DecorationHudBar c={deco.controls} />}
      {/* HUD overlay — fades out on inactivity, back in on any touch. Always
          pointer-events-none on this wrapper itself (every interactive
          descendant below — buttons, the settings panel, joysticks — already
          opts back in with its own pointer-events-auto); otherwise, since
          this covers the full screen and sits in front of the 3D view's
          sibling div, it silently swallows every touch/click that doesn't
          land exactly on one of those descendants, including all of the TV
          panels underneath. */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-700 ${uiVisible ? "opacity-100" : "opacity-0"}`}
      >
        {thereminAppOn && theremin.values.thereminOn && !settingsOpen && (
          <BodyminBadge theremin={theremin} audioOn={audioOn} />
        )}
        {/* Top bar: settings + speaker toggle + phone + fullscreen + share.
            Edit-mode (the "pencil") no longer lives here — it moved into the
            bathOS phone's dedicated Skärmar app.
            pt- includes safe-area-inset-top (notch/status bar), with an
            extra bump while isFullscreen so a browser/OS fullscreen hint
            bar at the very top doesn't sit under the buttons. pr- is wide
            enough to keep the right-hand button group clear of the
            persistent brand mark + clock in the top-right corner (see
            those elements' own safe-area-matched offsets above) instead of
            the two overlapping. */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 pl-[calc(env(safe-area-inset-left,0px)+1.5rem)] pr-[calc(env(safe-area-inset-right,0px)+4.5rem)] ${
            isFullscreen
              ? "pt-[calc(env(safe-area-inset-top,0px)+2.5rem)]"
              : "pt-[calc(env(safe-area-inset-top,0px)+1.5rem)]"
          }`}
        >
          <Movable id="topbar:audio" label={t("hud.audioOnTitle")}>
          <button
            onClick={() => setAudioOn((v) => !v)}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border ui-line-2 ui-surface ui-ink backdrop-blur-md transition active:scale-95 ui-press"
            aria-label={audioOn ? t("hud.audioMuteAria") : t("hud.audioUnmuteAria")}
            aria-pressed={audioOn}
            title={audioOn ? t("hud.audioOnTitle") : t("hud.audioOffTitle")}
          >
            {audioOn ? (
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 10v4h3l5 4V6L7 10H4z" />
                <path d="M16 8.5a4 4 0 010 7" />
                <path d="M18.5 6a7 7 0 010 12" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 10v4h3l5 4V6L7 10H4z" />
                <path d="M22 9l-6 6M16 9l6 6" />
              </svg>
            )}
          </button>
          </Movable>

          <Movable id="topbar:settings" label={t("hud.settingsOpenAria")}>
          <button
            onClick={() => {
              setWindPanelOpen(false);
              setSettingsOpen((s) => !s);
            }}
            className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
              settingsOpen ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink ui-press"
            }`}
            aria-label={settingsOpen ? t("hud.settingsCloseAria") : t("hud.settingsOpenAria")}
            aria-expanded={settingsOpen}
            title={settingsOpen ? t("hud.settingsCloseAria") : t("hud.settingsOpenAria")}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 13a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V19a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H4a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H10a1.65 1.65 0 001-1.51V4a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V10a1.65 1.65 0 001.51 1H20a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
            </svg>
          </button>
          </Movable>

          <div className="flex gap-2">
            <Movable id="topbar:respawn" label={t("hud.respawnAria")}>
            <button
              onClick={respawn}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border ui-line-2 ui-surface ui-ink backdrop-blur-md transition active:scale-95 ui-press"
              aria-label={t("hud.respawnAria")}
              title={t("hud.respawnAria")}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 21s-7-6.1-7-11a7 7 0 0114 0c0 4.9-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
            </button>
            </Movable>

            {sceneMapAppOn && sceneMap.values.sceneMapOn && sceneMapButtonSpot === "topbar" && (
              <Movable id="topbar:map" label={t("sceneMap.hudAria")}>
              <button
                onClick={toggleSceneMap}
                className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
                  sceneMapSnapshot ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink ui-press"
                }`}
                aria-label={t("sceneMap.hudAria")}
                aria-pressed={!!sceneMapSnapshot}
                title={t("sceneMap.hudAria")}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z" />
                  <path d="M9 4v13.5M15 6.5V20" />
                </svg>
              </button>
              </Movable>
            )}

            <Movable id="topbar:phone" label={t("hud.phoneOpenAria")}>
            <button
              onClick={() => setPhoneOpen((v) => !v)}
              className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
                phoneOpen ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink ui-press"
              }`}
              aria-label={phoneOpen ? t("hud.phoneCloseAria") : t("hud.phoneOpenAria")}
              aria-pressed={phoneOpen}
              title={phoneOpen ? t("hud.phoneCloseTitle") : t("hud.phoneOpenTitle")}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="7" y="2.5" width="10" height="19" rx="2" />
                <path d="M11 18h2" />
              </svg>
            </button>
            </Movable>

            {!nativeApp && (
            <Movable id="topbar:fullscreen" label={t("hud.fullscreenEnterAria")}>
            <button
              onClick={toggleFullscreen}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border ui-line-2 ui-surface ui-ink backdrop-blur-md transition active:scale-95 ui-press"
              aria-label={isFullscreen ? t("hud.fullscreenExitAria") : t("hud.fullscreenEnterAria")}
              aria-pressed={isFullscreen}
              title={isFullscreen ? t("hud.fullscreenExitAria") : t("hud.fullscreenEnterAria")}
            >
              {isFullscreen ? (
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 4v4H5M15 4v4h4M9 20v-4H5M15 20v-4h4" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                </svg>
              )}
            </button>
            </Movable>
            )}

            <Movable id="topbar:share" label={t("hud.shareBathAria")}>
            <button
              onClick={() => setShareBathOpen(true)}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border ui-line-2 ui-surface ui-ink backdrop-blur-md transition active:scale-95 ui-press"
              aria-label={t("hud.shareBathAria")}
              title={t("hud.shareBathAria")}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
            </button>
            </Movable>
            {/* GENVÄGAR: the pencil toggles main view edit mode. */}
            {shortcutsAppOn && <ShortcutsPencilButton />}
          </div>
        </div>

        {/* Controller layout, right side: the camera modes (SIMMARE/GUNGA/
            FLYG/BODYFLIGHT, see CAMERA_MODE_TAB_ORDER) and the quick toggles
            that used to sit as a dropdown and pill buttons along the top
            (WHIRLPOOL/TORNADO, RIDE, BADRINGAR) are one column of round icon
            buttons down the right edge, like a gamepad's face buttons. The
            active mode is lit. While an interval session drives cameraMode
            the mode buttons are disabled (the session's own alternation
            wins), and TORNADO/RIDE are hidden as before. A mode reached some
            other way (FARKOST via the app catalog) gets a button of its own
            while it's active, so the column never hides the current mode. */}
        <div
          className={`pointer-events-none absolute z-20 flex max-h-[calc(100dvh-26rem)] md:max-h-[calc(100dvh-21rem)] flex-col items-center gap-x-0 gap-y-1 right-[calc(env(safe-area-inset-right,0px)+1rem)] flex-wrap-reverse ${
            isFullscreen
              ? "top-[calc(env(safe-area-inset-top,0px)+5.5rem)]"
              : "top-[calc(env(safe-area-inset-top,0px)+4.5rem)]"
          }`}
        >
          {/* GENVÄGAR: every button is a movable, hideable element of the
              main view (apps/shortcuts/Movable). */}
          {(CAMERA_MODE_TAB_ORDER.includes(cameraMode)
            ? CAMERA_MODE_TAB_ORDER
            : [...CAMERA_MODE_TAB_ORDER, cameraMode]
          )
            .filter((m) => enabledCameraModes.includes(m))
            .map((m) => (
              <Movable key={m} id={`hud:mode:${m}`} label={t(CAMERA_MODE_LABEL_KEYS[m])}>
                <HudIconButton
                  label={
                    intervalSessionOn && m === cameraMode
                      ? `${t(CAMERA_MODE_LABEL_KEYS[m])} ${t("camera.mode.autoSuffix")}`
                      : t(CAMERA_MODE_LABEL_KEYS[m])
                  }
                  active={cameraMode === m}
                  disabled={intervalSessionOn}
                  onClick={() => setCameraMode(m)}
                >
                  <CameraModeIcon mode={m} />
                </HudIconButton>
              </Movable>
            ))}
          <Movable id="hud:divider" label={t("shortcuts.item.divider")}>
            <div className="ui-line-2 my-0.5 h-px w-6 border-t" aria-hidden="true" />
          </Movable>
          {!intervalSessionOn && tornadoAppOn && (
            <Movable
              id="hud:tornado"
              label={t(
                cameraMode === "float" || cameraMode === "bodyflight"
                  ? "hud.tornadoToggle.whirlpool"
                  : "hud.tornadoToggle.tornado",
              )}
            >
              <HudIconButton
                label={t(
                  cameraMode === "float" || cameraMode === "bodyflight"
                    ? "hud.tornadoToggle.whirlpool"
                    : "hud.tornadoToggle.tornado",
                )}
                active={tornadoOn}
                onClick={() => setTornadoOn((v) => !v)}
              >
                <Tornado className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              </HudIconButton>
            </Movable>
          )}
          {!intervalSessionOn && rideAppOn && (
            <Movable id="hud:ride" label={t("dial.camera.freakOut")}>
              <HudIconButton
                label={t("dial.camera.freakOut")}
                active={freakOutOn}
                onClick={() => setFreakOutOn((v) => !v)}
              >
                <FerrisWheel className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              </HudIconButton>
            </Movable>
          )}
          {/* AVFYRA: fire a rocket by hand while FYRVERKERI is on. Every
              press is a rocket, no cooldown (apps/fireworks/fireTrigger.ts). */}
          {fireworksAppOn && fireworksOn && (
            <Movable id="hud:fireworks-fire" label={t("dial.env.fireworksFire")}>
              <HudIconButton
                label={t("dial.env.fireworksFire")}
                ariaLabel={t("hud.fireworksFireAria")}
                onClick={fireFirework}
              >
                <Rocket className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              </HudIconButton>
            </Movable>
          )}
          {/* BADRINGAR: not hidden during interval sessions (unlike the
              tornado toggle), since the rings don't move the camera. */}
          <Movable id="hud:torus-rings" label={t("dial.env.torusRings")}>
            <HudIconButton
              label={t("dial.env.torusRings")}
              ariaLabel={t("hud.torusToggleAria")}
              active={torusRingsOn}
              onClick={() => setTorusRingsOn((v) => !v)}
            >
              <LifeBuoy className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
            </HudIconButton>
          </Movable>
          {/* VIND: opens the wind panel, where winds are added, aimed and
              tuned (apps/wind/WindPanel.tsx). Lit while any wind blows. */}
          <Movable id="hud:wind" label={t("wind.title")}>
            <HudIconButton
              label={t("wind.title")}
              ariaLabel={t("wind.openAria")}
              active={windPanelOpen || winds.some((w) => w.on && w.speed > 0)}
              onClick={() => {
                setSettingsOpen(false);
                setWindPanelOpen((v) => !v);
              }}
            >
              <Wind className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
            </HudIconButton>
          </Movable>
          {/* SCENERY: the scene/environment picker from the first settings
              group ("state"), on the main view too. Opens the same
              ScenerySelectorDialog. */}
          <Movable id="hud:scenery" label={t("sceneryPresets.buttonTitle")}>
            <ScenerySelectorButton
              {...settingsPanelProps}
              trigger={(open) => (
                <HudIconButton
                  label={t("sceneryPresets.buttonTitle")}
                  ariaLabel={t("sceneryPresets.buttonAriaLabel")}
                  onClick={() => {
                    setSettingsOpen(false);
                    setWindPanelOpen(false);
                    open();
                  }}
                >
                  <Mountain className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                </HudIconButton>
              )}
            />
          </Movable>
          {/* KARTA: the map button in this column instead of the top bar
              (MAP BUTTON PLACE = SIDE COLUMN). */}
          {sceneMapAppOn && sceneMap.values.sceneMapOn && sceneMapButtonSpot === "side" && (
            <Movable id="hud:map" label={t("sceneMap.hudAria")}>
              <HudIconButton
                label={t("sceneMap.title")}
                ariaLabel={t("sceneMap.hudAria")}
                active={!!sceneMapSnapshot}
                onClick={() => {
                  setWindPanelOpen(false);
                  toggleSceneMap();
                }}
              >
                <MapIcon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              </HudIconButton>
            </Movable>
          )}
        </div>
        {shortcutsAppOn && shortcutVisibility && (
          <ShortcutTray
            values={shortcutVisibility.values}
            apply={(patch) => applySettingsPatch(patch as Partial<Persisted>)}
            visibility={shortcutVisibility}
            modeLabel={(m) =>
              m in CAMERA_MODE_LABEL_KEYS ? t(CAMERA_MODE_LABEL_KEYS[m as CameraMode]) : m
            }
            hidden={settingsOpen}
          />
        )}
        {/* GENVÄGAR: the settings groups that shortcuts point at, rendered off
            screen so their rows hand the shortcuts live controls. */}
        {shortcutsAppOn && shortcutRowGroups.length > 0 && (
          <Suspense fallback={null}>
            <SettingsPanel {...settingsPanelProps} shortcutHostGroups={shortcutRowGroups} />
          </Suspense>
        )}
        {shortcutsAppOn && (
          <ShortcutsHost
            onAddShortcut={() => {
              setWindPanelOpen(false);
              setSettingsOpen(true);
            }}
          />
        )}
        {windPanelOpen && <WindHudPanel c={windControls} onClose={() => setWindPanelOpen(false)} />}
        <ShareBathDialog
          open={shareBathOpen}
          onClose={() => setShareBathOpen(false)}
          buildBathLink={buildBathLink}
        />

        {/* Collapsible settings panel. The outer div stays pointer-events-none
            and spans the full width only for centering (mx-auto) — it used
            to carry pointer-events-auto itself, which made its *entire*
            inset-x-0 strip (including the empty padding either side of the
            narrower centered card) swallow clicks, silently blocking the
            settings gear button in the top bar whenever it fell in that
            vertical band even though nothing was visibly drawn over it.
            pointer-events-auto now lives only on the card, which is also
            pushed down (accounting for safe-area-inset-top) clear of the
            top bar instead of merely overlapping it, and z-30 (same tier as
            the offline banner) instead of the top bar's z-20 makes it
            unambiguously on top while open. The header's own close button
            means closing no longer depends on that gear button at all. */}
        {settingsOpen && (
          <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+6rem)] z-30 mx-auto max-w-2xl px-6">
            <div className="pointer-events-auto flex max-h-[65vh] flex-col overflow-hidden rounded-3xl border ui-line-1 ui-surface-strong shadow-2xl backdrop-blur-xl">
              <div className="flex shrink-0 items-center justify-between border-b ui-line-2 px-4 py-2.5">
                <span className="text-[10px] font-light tracking-[0.28em] ui-ink-muted">
                  {t("hud.settingsOpenAria")}
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label={t("hud.settingsCloseAria")}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ui-line-2 ui-surface ui-ink transition active:scale-95 ui-press"
                >
                  ✕
                </button>
              </div>
              <div className="overflow-y-auto p-4">
                <Suspense fallback={null}>
                  <SettingsPanel {...settingsPanelProps} />
                </Suspense>
              </div>
            </div>
          </div>
        )}

        {/* Controller layout ("handkontroll"):
            Left: NAV as a steering wheel (movement, momentary). In NOCLIP/
            FARKOST the FRITT FALL/OMVÄND STIGNING/AUTO/HÄVNING/SVAJ pills
            sit in a column above it.
            Bottom center: a console of levers (see the console row in the
            drawer stack below) — STRÖM, SVAJ, VÅGRIKT and SYNVINKEL (LOOK),
            swapped per mode for DRIVA XZ/DRIVA Y/HOPP (NOCLIP) or LUFTSTRÖM/
            KROPP (BODYFLIGHT).
            Right: the camera modes and quick toggles as icon buttons (see
            above), with the water level's raise/lower regulator (NIVÅ DRIFT
            + NIVÅ RESET) at the bottom and TILL MITTEN beside it while
            TORNADO is on.
            STRÖM/HÖJD/SVAJ/VÅGRIKT also live in the bathOS phone's
            "Fjärrkontroll" app (VirtualPhone.tsx) — same state/handlers. In
            GUNGA, NAV/STRÖM move the swing's anchor — except with TORNADO on,
            where NAV's y axis instead steers in toward/out from the vortex
            (see updateTornadoLiveRadius). */}
        <Movable
          id="hud:nav"
          label={t("hud.joystick.nav")}
          className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+2rem)] left-[calc(env(safe-area-inset-left,0px)+1.5rem)] z-10 select-none"
        >
          <JoystickPad
            onChange={setStick}
            value={stick}
            label={t("hud.joystick.nav")}
            size="lg"
            variant="wheel"
          />
        </Movable>
        {(cameraMode === "noclip" || cameraMode === "watercraft") && (
          <Movable id="hud:noclip" label={t("shortcuts.element.altitude")} className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+11rem)] left-[calc(env(safe-area-inset-left,0px)+1.5rem)] z-10 select-none">
            <div className="flex flex-col items-start gap-1">
              <button
                type="button"
                onClick={() => {
                  setNoclipAutoAlternateOn(false);
                  setNoclipReverseRiseOn((v) => !v);
                }}
                aria-pressed={noclipReverseRiseOn}
                className={`pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95 ${
                  noclipReverseRiseOn
                    ? "ui-line-3 ui-tint-2 ui-ink"
                    : "ui-line-2 ui-surface ui-ink-muted"
                }`}
              >
                {t("hud.joystick.reverseRise")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNoclipAutoAlternateOn(false);
                  setNoclipFreeFallOn((v) => !v);
                }}
                aria-pressed={noclipFreeFallOn}
                className={`pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95 ${
                  noclipFreeFallOn
                    ? "ui-line-3 ui-tint-2 ui-ink"
                    : "ui-line-2 ui-surface ui-ink-muted"
                }`}
              >
                {t("hud.joystick.freeFall")}
              </button>
              {/* Optional hands-off cycling between the two above, interval
                  set in SETTINGS → KAMERA. */}
              <button
                type="button"
                onClick={() => setNoclipAutoAlternateOn((v) => !v)}
                aria-pressed={noclipAutoAlternateOn}
                className={`pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95 ${
                  noclipAutoAlternateOn
                    ? "ui-line-3 ui-tint-2 ui-ink"
                    : "ui-line-2 ui-surface ui-ink-muted"
                }`}
              >
                {t("hud.joystick.autoAlternate")}
              </button>
              {/* HEAVE/SWAY: opt in to riding the wave's own vertical bob/
                  horizontal sway on top of the free-flight position — purely
                  cosmetic, applies the same above or under the surface, only
                  while HOPP is in STILL, easing with NOCLIP EASE. */}
              <button
                type="button"
                onClick={() => setNoclipHeaveOn((v) => !v)}
                aria-pressed={noclipHeaveOn}
                className={`pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95 ${
                  noclipHeaveOn ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink-muted"
                }`}
              >
                {t("hud.joystick.heave")}
              </button>
              <button
                type="button"
                onClick={() => setNoclipSwayOn((v) => !v)}
                aria-pressed={noclipSwayOn}
                className={`pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95 ${
                  noclipSwayOn ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink-muted"
                }`}
              >
                {t("hud.joystick.sway")}
              </button>
            </div>
          </Movable>
        )}
        {/* NIVÅ: the water level's raise/lower regulator, bottom right. Not
            gated behind a cameraMode check — the water level drifts the same
            way however the camera is moving. Extra bottom clearance keeps it
            clear of the "Edit with Lovable" badge Lovable's published
            preview pins to the bottom-right corner. */}
        <Movable id="hud:level" label={t("shortcuts.element.level")} className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+2rem)] right-[calc(env(safe-area-inset-right,0px)+1.75rem)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] z-10 select-none">
          <div className="flex flex-col items-center gap-1">
            <VerticalDial
              value={depthDriftSpeed}
              onChange={setDepthDriftSpeedUser}
              label={t("hud.joystick.levelDrift")}
              min={-20}
              max={20}
              height={120}
            />
            <button
              type="button"
              onClick={resetDepthLevel}
              className="ui-line-2 ui-surface ui-ink-muted pointer-events-auto rounded-full border px-2 py-0.5 text-[8px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95"
            >
              {t("hud.levelReset")}
            </button>
          </div>
        </Movable>
        {/* STRÖMMAR: leave the whirlpool / current the bather is being pulled
            into. Bottom centre, under the lever console. */}
        {(streamifyStatus.whirlpool || streamifyStatus.stream) && (
          <Movable id="hud:streamify" label={t("shortcuts.element.streamify")} className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+0.25rem)] left-1/2 z-20 flex -translate-x-1/2 gap-2 select-none">
            {streamifyStatus.whirlpool && (
              <button
                type="button"
                onClick={() => {
                  streamifyRtRef.current?.exitWhirlpool(posRef.current.x, posRef.current.z);
                  setTornadoOn(false);
                  streamifyStatusRef.current = { ...streamifyStatusRef.current, whirlpool: false };
                  setStreamifyStatus(streamifyStatusRef.current);
                }}
                className="ui-line-2 ui-surface ui-ink-muted pointer-events-auto rounded-full border px-3 py-1 text-[9px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95"
              >
                {t("hud.streamify.exitWhirlpool")}
              </button>
            )}
            {streamifyStatus.stream && (
              <button
                type="button"
                onClick={() => {
                  streamifyRtRef.current?.exitStream();
                  streamifyStatusRef.current = { ...streamifyStatusRef.current, stream: false };
                  setStreamifyStatus(streamifyStatusRef.current);
                }}
                className="ui-line-2 ui-surface ui-ink-muted pointer-events-auto rounded-full border px-3 py-1 text-[9px] font-light tracking-[0.2em] backdrop-blur-md transition active:scale-95"
              >
                {t("hud.streamify.exitCurrent")}
              </button>
            )}
          </Movable>
        )}
        {/* TORNADO DISTANCE and TO CENTER speed: live orbit distance plus the
            pull-rate fader, left of the level regulator. */}
        {tornadoOn && (
          <Movable group id="hud:tornado-center" label={t("dial.camera.tornadoDistanceToCenter")} className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+3.5rem)] right-[calc(env(safe-area-inset-right,0px)+6rem)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+6rem)] z-10 select-none">
            <div className="flex items-end gap-2">
              <Movable
                nested
                id="hud:tornado-center:distance"
                label={t("dial.camera.tornadoDistanceToCenter")}
                className="flex flex-col items-center gap-1"
              >
                <VerticalDial
                  value={tornadoLiveDistance}
                  onChange={(distance) => {
                    const boundedDistance = Math.max(
                      0,
                      Math.min(tornadoMaxDistance(tornadoRadius), distance),
                    );
                    const side = tornadoLiveRadiusRef.current < 0 ? -1 : 1;
                    tornadoLiveRadiusRef.current = side * boundedDistance;
                    setTornadoLiveDistance(boundedDistance);
                  }}
                  label={t("dial.camera.tornadoDistanceToCenter")}
                  min={0}
                  max={tornadoMaxDistance(tornadoRadius)}
                />
                <span className="ui-ink text-[10px] font-medium tabular-nums">
                  {tornadoLiveDistance.toFixed(1)}m
                </span>
              </Movable>
              {cameraMode !== "watercraft" && (
                <Movable
                  nested
                  id="hud:tornado-center:pull"
                  label={t("hud.joystick.tornadoCenter")}
                >
                  <VerticalDial
                    value={tornadoRadialSpeed}
                    onChange={setTornadoRadialSpeed}
                    label={t("hud.joystick.tornadoCenter")}
                    min={-1}
                    max={1}
                  />
                </Movable>
              )}
            </div>
          </Movable>
        )}
        {/* The lever console: the controller's bottom-center row of
            sticks/levers, just under the camera drawer. Below md it rises
            above the NAV wheel and the level regulator, since the three
            don't fit side by side on a portrait phone. */}
        <Movable group id="hud:levers" label={t("shortcuts.element.levers")} className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+14rem)] left-1/2 z-10 flex -translate-x-1/2 md:bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] max-w-[calc(100vw-2rem)] items-end justify-center gap-2.5 select-none">
          {(cameraMode === "float" || cameraMode === "swing" || cameraMode === "bodyflight") && (
            <Movable nested id="hud:lever:current" label={t("hud.joystick.current")}>
              <JoystickPad
                onChange={remoteControllerProps.onDriftChange}
                value={remoteControllerProps.driftStick}
                label={t("hud.joystick.current")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {cameraMode === "swing" && (
            <Movable nested id="hud:lever:swing" label={t("hud.joystick.swingXZ")}>
              <JoystickPad
                onChange={setSwingPad}
                value={swingPad}
                label={t("hud.joystick.swingXZ")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {cameraMode === "float" && (
            <Movable nested id="hud:lever:sway" label={t("hud.joystick.sway")}>
              <JoystickPad
                onChange={remoteControllerProps.onSwayChange}
                value={remoteControllerProps.swayStick}
                label={t("hud.joystick.sway")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {cameraMode === "float" && (
            <Movable nested id="hud:lever:wave-direction" label={t("hud.joystick.waveDirection")}>
              <JoystickPad
                onChange={remoteControllerProps.onWaveDirChange}
                value={remoteControllerProps.waveDirStick}
                label={t("hud.joystick.waveDirection")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {/* NOCLIP/FARKOST: DRIVA XZ and DRIVA Y (HÖJD/vertStick, sticky
              here) in STRÖM/SVAJ's places, then HOPP — the tri-state
              RISE/STILL/FALL lever driving the same state as the FRITT
              FALL/OMVÄND STIGNING pills by the wheel. */}
          {(cameraMode === "noclip" || cameraMode === "watercraft") && (
            <Movable nested id="hud:lever:drift-xz" label={t("hud.joystick.noclipDriftXZ")}>
              <JoystickPad
                onChange={remoteControllerProps.onNoclipDriftChange}
                value={remoteControllerProps.noclipDriftStick}
                label={t("hud.joystick.noclipDriftXZ")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {(cameraMode === "noclip" || cameraMode === "watercraft") && (
            <Movable nested id="hud:lever:drift-y" label={t("hud.joystick.noclipDriftY")}>
              <JoystickPad
                label={t("hud.joystick.noclipDriftY")}
                value={vertStick}
                onChange={setVertStick}
                size="sm"
                sticky
              />
            </Movable>
          )}
          {(cameraMode === "noclip" || cameraMode === "watercraft") && (
            <Movable nested id="hud:lever:jump" label={t("hud.joystick.jump")}>
              <VerticalModeSlider
                value={noclipVerticalMode}
                onChange={setNoclipVerticalMode}
                label={t("hud.joystick.jump")}
                height={80}
              />
            </Movable>
          )}
          {/* BODYFLIGHT: LUFTSTRÖM (the updraft's strength) as a lever
              in SVAJ's place, and KROPP (posture: up/down stands the body
              head or feet first and it falls faster, centered lies flat
              and floats, sideways banks) in VÅGRIKT's. */}
          {cameraMode === "bodyflight" && (
            <Movable nested id="hud:lever:airflow" label={t("hud.joystick.airflow")}>
              <VerticalDial
                value={bodyflightAirflow}
                onChange={(v) => setBodyflightAirflow(Math.round(v))}
                onReset={() => setBodyflightAirflow(DEFAULTS.bodyflightAirflow)}
                label={t("hud.joystick.airflow")}
                min={0}
                max={BODYFLIGHT_AIRFLOW_MAX}
                height={72}
              />
            </Movable>
          )}
          {cameraMode === "bodyflight" && (
            <Movable nested id="hud:lever:body" label={t("hud.joystick.body")}>
              <JoystickPad
                onChange={setBodyStick}
                value={bodyStick}
                label={t("hud.joystick.body")}
                size="sm"
                sticky
              />
            </Movable>
          )}
          <Movable nested id="hud:lever:look" label={t("hud.joystick.look")}>
            <JoystickPad
              onChange={setRotStick}
              value={rotStick}
              label={t("hud.joystick.look")}
              size="sm"
            />
          </Movable>
          <Movable nested id="hud:lever:look-spin" label={t("hud.joystick.lookSpin")}>
            <JoystickPad
              onChange={setLookSpinStick}
              value={lookSpinStick}
              label={t("hud.joystick.lookSpin")}
              size="sm"
              sticky
            />
          </Movable>
        </Movable>

        {/* RIDE OVERLAY: while the ride is on, its most-used dials sit on
            screen down the left edge (between the top bar and the left
            joystick) so they can be played with mid-ride without opening
            the drawer. Hidden while the RIDE drawer tab is showing the same
            dials, and switchable off with RIDE OVERLAY. */}
        {freakOutOn &&
          freakOutOverlayOn &&
          !settingsOpen &&
          !(cameraDrawerOpen && cameraDrawerTab === "freakout") && (
            <Movable id="hud:ride-overlay" label={t("shortcuts.element.rideOverlay")} className="pointer-events-auto absolute left-[calc(env(safe-area-inset-left,0px)+1rem)] top-[calc(env(safe-area-inset-top,0px)+5.5rem)] z-20 flex max-h-[calc(100%-22rem)] max-w-[calc(100%-2rem)] flex-col items-start gap-1.5 overflow-y-auto">
              <PadSlider
                id="dial.camera.freakOutOverlaySwingSpeed"
                label={t("dial.camera.freakOutOverlaySwingSpeed")}
                value={freakOutSwingSpeed}
                min={0}
                max={mx("freakOutSwingSpeed")}
                step={0.05}
                curve={2}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={setFreakOutSwingSpeed}
              />
              <PadSlider
                id="dial.camera.freakOutOverlaySwingAngle"
                label={t("dial.camera.freakOutOverlaySwingAngle")}
                value={freakOutSwingAngle}
                min={0}
                max={180}
                step={1}
                format={(v) => `${v.toFixed(0)}°`}
                onChange={setFreakOutSwingAngle}
              />
              <PadSlider
                id="dial.camera.freakOutOverlaySwingAxis"
                label={t("dial.camera.freakOutOverlaySwingAxis")}
                value={freakOutSwingAxis}
                min={0}
                max={180}
                step={1}
                format={(v) => `${v.toFixed(0)}°`}
                onChange={setFreakOutSwingAxis}
              />
              <PadSlider
                id="dial.camera.freakOutOverlaySwingAngle2"
                label={t("dial.camera.freakOutOverlaySwingAngle2")}
                value={freakOutSwingAngle2}
                min={0}
                max={180}
                step={1}
                format={(v) => `${v.toFixed(0)}°`}
                onChange={setFreakOutSwingAngle2}
              />
              <PadSlider
                id="dial.camera.freakOutOverlaySwingAxis2"
                label={t("dial.camera.freakOutOverlaySwingAxis2")}
                value={freakOutSwingAxis2}
                min={0}
                max={180}
                step={1}
                format={(v) => `${v.toFixed(0)}°`}
                onChange={setFreakOutSwingAxis2}
              />
              <PadSlider
                id="dial.camera.freakOutOverlayRotationSpeed"
                label={t("dial.camera.freakOutOverlayRotationSpeed")}
                value={freakOutRotationSpeed}
                min={0}
                max={mx("freakOutRotationSpeed")}
                step={0.05}
                curve={2}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={setFreakOutRotationSpeed}
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFreakOutRotationAxis(
                      (a) =>
                        FREAK_OUT_AXES[(FREAK_OUT_AXES.indexOf(a) + 1) % FREAK_OUT_AXES.length],
                    )
                  }
                  className="ui-line-2 ui-surface ui-ink rounded-full border px-3 py-1.5 text-[9px] font-light tracking-[0.28em] backdrop-blur-md transition active:scale-95"
                >
                  {t("dial.camera.freakOutOverlayRotationAxis")}:{" "}
                  {freakOutRotationAxis.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => setFreakOutRotationKickOn((v) => !v)}
                  aria-pressed={freakOutRotationKickOn}
                  className={`rounded-full border px-3 py-1.5 text-[9px] font-light tracking-[0.28em] backdrop-blur-md transition active:scale-95 ${
                    freakOutRotationKickOn
                      ? "ui-line-3 ui-tint-2 ui-ink"
                      : "ui-line-2 ui-surface ui-ink-muted"
                  }`}
                >
                  {t("dial.camera.freakOutOverlayKick")}:{" "}
                  {t(freakOutRotationKickOn ? "common.on" : "common.off")}
                </button>
              </div>
              {freakOutRotationKickOn && (
                <PadSlider
                  id="dial.camera.freakOutOverlayKickStrength"
                  label={t("dial.camera.freakOutOverlayKickStrength")}
                  value={freakOutRotationKick}
                  min={0}
                  max={mx("freakOutRotationKick")}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={setFreakOutRotationKick}
                />
              )}
            </Movable>
          )}

        {/* Quick per-camera-mode settings — tucked behind their own bottom
            drawer (like SETTINGS) instead of always-on sliders sitting right
            next to the joysticks, so a stray touch near bottom-center can't
            accidentally nudge a value mid-session. Bottom-center, clear of
            the joystick columns hugging each side. A tab row picks which
            mode's dials are showing — cameraDrawerTab defaults to (and
            re-syncs on) whatever cameraMode actually switches to (see the
            effect above), so opening the drawer right after switching modes
            (top toggle or KAMERA settings dial) always lands on that mode's
            tab, while still letting it be browsed independently once open.
            Each slider is curved rather than linear (see PadSliderCurve): the
            useful settings all live near the bottom of these ranges — VÅG's
            default is 0.5 of 100 — so a linear track put every calm sea
            inside its first pixel and made the first touch of the slider a
            cliff. Hidden entirely in watercraft mode — none of its sliders
            apply there (building/sculpting have no wave-speed-style dials),
            and it would otherwise collide with WatercraftHud occupying the
            same bottom-center spot. */}
        {cameraMode !== "watercraft" && (
          <Movable id="hud:camera-drawer" label={t("shortcuts.element.cameraDrawer")} className="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom,0px)+22rem)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+9.5rem)] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
            {cameraDrawerOpen && (
              <div className="flex flex-col items-center gap-2 rounded-3xl border ui-line-1 ui-surface-strong p-4 shadow-2xl backdrop-blur-xl">
                {/* One row that swipes sideways when the tabs don't fit,
                    instead of wrapping onto extra rows. */}
                <div
                  ref={drawerTabRowRef}
                  className="flex max-w-[calc(100vw-5rem)] touch-pan-x flex-nowrap gap-1 overflow-x-auto overscroll-x-contain rounded-2xl border ui-line-1 ui-surface p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:shrink-0"
                >
                  {enabledCameraModes.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCameraDrawerTab(m)}
                      aria-pressed={cameraDrawerTab === m}
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-[9px] font-light tracking-[0.2em] transition active:scale-95 ${
                        cameraDrawerTab === m ? "ui-tint-2 ui-ink" : "ui-ink-muted"
                      }`}
                    >
                      {t(CAMERA_MODE_LABEL_KEYS[m])}
                    </button>
                  ))}
                  {tornadoAppOn && (
                    <button
                      type="button"
                      onClick={() => setCameraDrawerTab("tornado")}
                      aria-pressed={cameraDrawerTab === "tornado"}
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-[9px] font-light tracking-[0.2em] transition active:scale-95 ${
                        cameraDrawerTab === "tornado" ? "ui-tint-2 ui-ink" : "ui-ink-muted"
                      }`}
                    >
                      {t("dial.camera.tornado")}
                    </button>
                  )}
                  {rideAppOn && (
                    <button
                      type="button"
                      onClick={() => setCameraDrawerTab("freakout")}
                      aria-pressed={cameraDrawerTab === "freakout"}
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-[9px] font-light tracking-[0.2em] transition active:scale-95 ${
                        cameraDrawerTab === "freakout" ? "ui-tint-2 ui-ink" : "ui-ink-muted"
                      }`}
                    >
                      {t("dial.camera.freakOut")}
                    </button>
                  )}
                  {(["torus", "sky", "level"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCameraDrawerTab(tab)}
                      aria-pressed={cameraDrawerTab === tab}
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-[9px] font-light tracking-[0.2em] transition active:scale-95 ${
                        cameraDrawerTab === tab ? "ui-tint-2 ui-ink" : "ui-ink-muted"
                      }`}
                    >
                      {t(DRAWER_EXTRA_TAB_LABEL_KEYS[tab])}
                    </button>
                  ))}
                </div>
                {/* The tab's own controls scroll inside a capped height
                    (the tab row above stays put), so a long tab like
                    FREAK OUT never pushes the drawer off the top of the
                    screen. */}
                <div className="flex max-h-[min(55vh,calc(100dvh-34rem))] w-full md:max-h-[min(55vh,calc(100dvh-22rem))] flex-col items-center gap-2 overflow-y-auto overscroll-contain">
                  {cameraDrawerTab === "float" && (
                    <>
                      <PadSlider
                        id="hud.slider.wave"
                        label={t("hud.slider.wave")}
                        value={waveAmp}
                        min={0}
                        max={mx("waveAmp")}
                        step={0.5}
                        curve={4}
                        format={(v) => `${v.toFixed(2)}m`}
                        onChange={setWaveAmp}
                      />
                      <PadSlider
                        id="hud.slider.tempo"
                        label={t("hud.slider.tempo")}
                        value={waveSpeed}
                        min={0}
                        max={10}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setWaveSpeed}
                      />
                      {/* Geometric, not power-curved: FREKVENS is a multiplier,
                      so half speed (0.5×) and double (2×) should sit equally
                      far from 1×. */}
                      <PadSlider
                        id="hud.slider.frequency"
                        label={t("hud.slider.frequency")}
                        value={waveFreq}
                        min={WAVE_FREQ_MIN}
                        max={WAVE_FREQ_MAX}
                        step={0.05}
                        curve="log"
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setWaveFreq}
                      />
                    </>
                  )}
                  {cameraDrawerTab === "noclip" && (
                    <>
                      <PadSlider
                        id="dial.camera.noclipSpeed"
                        label={t("dial.camera.noclipSpeed")}
                        value={noclipSpeed}
                        min={0.2}
                        max={6}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}×`}
                        onChange={setNoclipSpeed}
                      />
                      <PadSlider
                        id="dial.camera.noclipFallRiseSpeed"
                        label={t("dial.camera.noclipFallRiseSpeed")}
                        value={noclipFallRiseSpeed}
                        min={2}
                        max={300}
                        step={2}
                        curve={2}
                        format={(v) => `${v.toFixed(0)}m/s`}
                        onChange={setNoclipFallRiseSpeed}
                      />
                    </>
                  )}
                  {cameraDrawerTab === "bodyflight" && (
                    <>
                      <PadSlider
                        id="dial.camera.bodyflightAirflow"
                        label={t("dial.camera.bodyflightAirflow")}
                        value={bodyflightAirflow}
                        min={0}
                        max={BODYFLIGHT_AIRFLOW_MAX}
                        step={1}
                        format={(v) => `${v.toFixed(0)}m/s`}
                        onChange={setBodyflightAirflow}
                      />
                      <PadSlider
                        id="dial.camera.bodyflightGravity"
                        label={t("dial.camera.bodyflightGravity")}
                        value={bodyflightGravity}
                        min={0}
                        max={BODYFLIGHT_GRAVITY_MAX}
                        step={0.05}
                        format={(v) => `${v.toFixed(2)}g`}
                        onChange={setBodyflightGravity}
                      />
                      <PadSlider
                        id="dial.camera.bodyflightHoverHeight"
                        label={t("dial.camera.bodyflightHoverHeight")}
                        value={bodyflightHoverHeight}
                        min={BODYFLIGHT_HOVER_MIN}
                        max={BODYFLIGHT_HOVER_MAX}
                        step={0.5}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setBodyflightHoverHeight}
                      />
                    </>
                  )}
                  {cameraDrawerTab === "swing" && (
                    <>
                      <PadSlider
                        id="dial.camera.swingIntensity"
                        label={t("dial.camera.swingIntensity")}
                        value={swingIntensity}
                        min={0.0001}
                        max={mx("swingIntensity")}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingIntensity}
                      />
                      <PadSlider
                        id="dial.camera.swingSpeed"
                        label={t("dial.camera.swingSpeed")}
                        value={swingSpeed}
                        min={0.1}
                        max={mx("swingSpeed")}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingSpeed}
                      />
                      <PadSlider
                        id="dial.camera.swingForwardAngle"
                        label={t("dial.camera.swingForwardAngle")}
                        value={swingForwardAngle}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setSwingForwardAngleUi}
                      />
                      <PadSlider
                        id="dial.camera.swingBackwardAngle"
                        label={t("dial.camera.swingBackwardAngle")}
                        value={swingBackwardAngle}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setSwingBackwardAngleUi}
                      />
                      <PadSlider
                        id="dial.camera.swingLeftAngle"
                        label={t("dial.camera.swingLeftAngle")}
                        value={swingLeftAngle}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setSwingLeftAngleUi}
                      />
                      <PadSlider
                        id="dial.camera.swingRightAngle"
                        label={t("dial.camera.swingRightAngle")}
                        value={swingRightAngle}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setSwingRightAngleUi}
                      />
                      <PadSlider
                        id="dial.camera.swingForwardPace"
                        label={t("dial.camera.swingForwardPace")}
                        value={swingForwardPace}
                        min={0.1}
                        max={15}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingForwardPaceUi}
                      />
                      <PadSlider
                        id="dial.camera.swingBackwardPace"
                        label={t("dial.camera.swingBackwardPace")}
                        value={swingBackwardPace}
                        min={0.1}
                        max={15}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingBackwardPaceUi}
                      />
                      <PadSlider
                        id="dial.camera.swingLeftPace"
                        label={t("dial.camera.swingLeftPace")}
                        value={swingLeftPace}
                        min={0.1}
                        max={15}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingLeftPaceUi}
                      />
                      <PadSlider
                        id="dial.camera.swingRightPace"
                        label={t("dial.camera.swingRightPace")}
                        value={swingRightPace}
                        min={0.1}
                        max={15}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setSwingRightPaceUi}
                      />
                      <button
                        type="button"
                        onClick={() => setSwingMirror((v) => !v)}
                        aria-pressed={swingMirror}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          swingMirror
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.swingMirror")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSwingCameraTilt((v) => !v)}
                        aria-pressed={swingCameraTilt}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          swingCameraTilt
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.swingCameraTilt")}:{" "}
                        {t(swingCameraTilt ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.camera.swingPositionY"
                        label={t("dial.camera.swingPositionY")}
                        value={swingPositionY}
                        min={0}
                        max={1000}
                        step={1}
                        curve={2}
                        format={(v) => `${v.toFixed(0)}m`}
                        onChange={setSwingPositionY}
                      />
                      <PadSlider
                        id="dial.camera.swingHeight"
                        label={t("dial.camera.swingHeight")}
                        value={swingHeight}
                        min={0}
                        max={1000}
                        step={1}
                        curve={2}
                        format={(v) => `${v.toFixed(0)}m`}
                        onChange={setSwingHeight}
                      />
                      <button
                        type="button"
                        onClick={() => setSwingKeepSpeedOn(!swingKeepSpeed)}
                        aria-pressed={swingKeepSpeed}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          swingKeepSpeed
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.swingKeepSpeed")}:{" "}
                        {t(swingKeepSpeed ? "common.on" : "common.off")}
                      </button>
                    </>
                  )}
                  {/* BADRINGAR: the bath-ring field's main dials (the rest —
                    opacity, texture, grid size, reach, fade — stay under
                    MILJÖ in the full settings panel). TÄTHET VERTIKALT is the
                    inverse of torusVerticalSpacing (rings per meter), so
                    dragging right packs the rings closer together. */}
                  {cameraDrawerTab === "torus" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTorusRingsOn((v) => !v)}
                        aria-pressed={torusRingsOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          torusRingsOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.torusRings")}: {t(torusRingsOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.env.torusScale"
                        label={t("dial.env.torusScale")}
                        value={torusScale}
                        min={0.1}
                        max={20}
                        step={0.1}
                        curve="log"
                        format={(v) => `${v.toFixed(1)}×`}
                        onChange={setTorusScale}
                      />
                      <PadSlider
                        id="dial.env.torusTube"
                        label={t("dial.env.torusTube")}
                        value={torusTube}
                        min={0.01}
                        max={1}
                        step={0.01}
                        curve="log"
                        format={(v) => `${v.toFixed(2)}m`}
                        onChange={setTorusTube}
                      />
                      <PadSlider
                        id="common.opacity"
                        label={t("common.opacity")}
                        value={torusOpacity}
                        min={0}
                        max={1}
                        step={0.05}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={setTorusOpacity}
                      />
                      <PadSlider
                        id="dial.env.torusCellSize"
                        label={t("dial.env.torusCellSize")}
                        value={torusCellSize}
                        min={0}
                        max={30}
                        step={0.5}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setTorusCellSize}
                      />
                      <PadSlider
                        id="dial.env.torusVerticalSpacing"
                        label={t("dial.env.torusVerticalSpacing")}
                        value={torusVerticalSpacing}
                        min={0}
                        max={20}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setTorusVerticalSpacing}
                      />
                      <PadSlider
                        id="dial.env.torusVerticalCount"
                        label={t("dial.env.torusVerticalCount")}
                        value={torusVerticalCount}
                        min={1}
                        max={21}
                        step={2}
                        format={(v) => `${v.toFixed(0)}`}
                        onChange={(v) =>
                          setTorusVerticalCount(Math.max(1, Math.min(21, Math.round(v))))
                        }
                      />
                    </>
                  )}
                  {/* HIMMEL: quick sky & cloud layer dials, mirrored from MILJÖ. */}
                  {cameraDrawerTab === "sky" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setMidCloudsOn((v) => !v)}
                        aria-pressed={midCloudsOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          midCloudsOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.midClouds")}: {t(midCloudsOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.env.midCloudsHeight"
                        label={t("dial.env.midCloudsHeight")}
                        value={midCloudsHeight}
                        min={0.05}
                        max={0.95}
                        step={0.05}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={setMidCloudsHeight}
                      />
                      <button
                        type="button"
                        onClick={() => setSkyCloudsOn((v) => !v)}
                        aria-pressed={skyCloudsOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          skyCloudsOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.skyClouds")}: {t(skyCloudsOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.env.skyCloudsAltitude"
                        label={t("dial.env.skyCloudsAltitude")}
                        value={skyCloudsAltitude}
                        min={SKY_CLOUDS_ALTITUDE_MIN}
                        max={SKY_CLOUDS_ALTITUDE_MAX}
                        step={50}
                        format={(v) => `${Math.round(v)} m`}
                        onChange={setSkyCloudsAltitude}
                      />
                      <button
                        type="button"
                        onClick={() => setBottomClouds3d((v) => !v)}
                        aria-pressed={bottomClouds3d}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          bottomClouds3d
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.bottomClouds3d")}:{" "}
                        {t(bottomClouds3d ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMidClouds3d((v) => !v)}
                        aria-pressed={midClouds3d}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          midClouds3d
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.midClouds3d")}: {t(midClouds3d ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSkyClouds3d((v) => !v)}
                        aria-pressed={skyClouds3d}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          skyClouds3d
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.skyClouds3d")}: {t(skyClouds3d ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSkyPuffsOn((v) => !v)}
                        aria-pressed={skyPuffsOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          skyPuffsOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.env.skyPuffs")}: {t(skyPuffsOn ? "common.on" : "common.off")}
                      </button>
                    </>
                  )}
                  {/* NIVÅ: every LEVEL DRIFT setting in one place — the rate,
                    DRIFT SINUS on top of it, and NIVÅ RESET. */}
                  {cameraDrawerTab === "level" && (
                    <>
                      <PadSlider
                        id="dial.water.driftSpeed"
                        label={t("dial.water.driftSpeed")}
                        value={depthDriftSpeed}
                        min={-20}
                        max={20}
                        step={0.1}
                        format={(v) => `${v.toFixed(1)}m/s`}
                        onChange={setDepthDriftSpeedUser}
                      />
                      <button
                        type="button"
                        onClick={() => setDepthDriftSineOn((v) => !v)}
                        aria-pressed={depthDriftSineOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          depthDriftSineOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.water.driftSine")}:{" "}
                        {t(depthDriftSineOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.water.driftSineAmp"
                        label={t("dial.water.driftSineAmp")}
                        value={depthDriftSineAmp}
                        min={0}
                        max={20}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}m/s`}
                        onChange={setDepthDriftSineAmp}
                      />
                      <PadSlider
                        id="dial.water.driftSineSpeed"
                        label={t("dial.water.driftSineSpeed")}
                        value={depthDriftSineSpeed}
                        min={0.01}
                        max={2}
                        step={0.01}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}Hz`}
                        onChange={setDepthDriftSineSpeed}
                      />
                      <PadSlider
                        id="dial.water.driftSinePhase"
                        label={t("dial.water.driftSinePhase")}
                        value={depthDriftSinePhase}
                        min={0}
                        max={359}
                        step={1}
                        format={(v) => `${Math.round(v)}°`}
                        onChange={setDepthDriftSinePhase}
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDepthDriftSpeedUser(0)}
                          className="ui-line-2 ui-surface ui-ink-muted rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95"
                        >
                          {t("hud.driftStop")}
                        </button>
                        <button
                          type="button"
                          onClick={resetDepthLevel}
                          className="ui-line-2 ui-surface ui-ink-muted rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95"
                        >
                          {t("hud.levelReset")}
                        </button>
                      </div>
                    </>
                  )}
                  {/* TORNADO: a fixed tab (not tied to any one camera mode)
                    exposing every tornado* setting at once — mirrors the old
                    standalone VIRVEL tab this drawer used to have. */}
                  {/* FREAK OUT: the carousel ride's own tab — it runs on
                    top of whichever camera mode is active, like TORNADO. Ring
                    axes live in the full settings panel. */}
                  {cameraDrawerTab === "freakout" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSwingCameraTilt((v) => !v)}
                        aria-pressed={swingCameraTilt}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          swingCameraTilt
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.swingCameraTilt")}:{" "}
                        {t(swingCameraTilt ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutOn((v) => !v)}
                        aria-pressed={freakOutOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOut")}: {t(freakOutOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.camera.freakOutSwingAngle"
                        label={t("dial.camera.freakOutSwingAngle")}
                        value={freakOutSwingAngle}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setFreakOutSwingAngle}
                      />
                      <PadSlider
                        id="dial.camera.freakOutSwingAxis"
                        label={t("dial.camera.freakOutSwingAxis")}
                        value={freakOutSwingAxis}
                        min={0}
                        max={180}
                        step={1}
                        format={(v) => `${v.toFixed(0)}°`}
                        onChange={setFreakOutSwingAxis}
                      />
                      <PadSlider
                        id="dial.camera.freakOutSwingSpeed"
                        label={t("dial.camera.freakOutSwingSpeed")}
                        value={freakOutSwingSpeed}
                        min={0}
                        max={mx("freakOutSwingSpeed")}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setFreakOutSwingSpeed}
                      />
                      <PadSlider
                        id="dial.camera.freakOutSwingLength"
                        label={t("dial.camera.freakOutSwingLength")}
                        value={freakOutSwingLength}
                        min={0}
                        max={mx("freakOutSwingLength")}
                        step={0.5}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setFreakOutSwingLength}
                      />
                      <PadSlider
                        id="dial.camera.freakOutFloatYOffset"
                        label={t("dial.camera.freakOutFloatYOffset")}
                        value={freakOutFloatYOffset}
                        min={0}
                        max={mx("freakOutFloatYOffset")}
                        step={0.5}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setFreakOutFloatYOffset}
                      />
                      <button
                        type="button"
                        onClick={() => setFreakOutOverlayOn((v) => !v)}
                        aria-pressed={freakOutOverlayOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutOverlayOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutOverlayOn")}:{" "}
                        {t(freakOutOverlayOn ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutRotationOn((v) => !v)}
                        aria-pressed={freakOutRotationOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutRotationOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutRotationOn")}:{" "}
                        {t(freakOutRotationOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.camera.freakOutRotationSpeed"
                        label={t("dial.camera.freakOutRotationSpeed")}
                        value={freakOutRotationSpeed}
                        min={0}
                        max={mx("freakOutRotationSpeed")}
                        step={0.05}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setFreakOutRotationSpeed}
                      />
                      <PadSlider
                        id="dial.camera.freakOutRotationPeakSpeed"
                        label={t("dial.camera.freakOutRotationPeakSpeed")}
                        value={freakOutRotationPeakSpeed}
                        min={0}
                        max={1}
                        step={0.05}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={setFreakOutRotationPeakSpeed}
                      />
                      <PadSlider
                        id="dial.camera.freakOutRotationRecovery"
                        label={t("dial.camera.freakOutRotationRecovery")}
                        value={freakOutRotationRecovery}
                        min={0.25}
                        max={4}
                        step={0.05}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setFreakOutRotationRecovery}
                      />
                      <button
                        type="button"
                        onClick={() => setFreakOutRotationKickOn((v) => !v)}
                        aria-pressed={freakOutRotationKickOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutRotationKickOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutRotationKickOn")}:{" "}
                        {t(freakOutRotationKickOn ? "common.on" : "common.off")}
                      </button>
                      {freakOutRotationKickOn && (
                        <PadSlider
                          id="dial.camera.freakOutRotationKick"
                          label={t("dial.camera.freakOutRotationKick")}
                          value={freakOutRotationKick}
                          min={0}
                          max={mx("freakOutRotationKick")}
                          step={0.05}
                          format={(v) => `${v.toFixed(2)}×`}
                          onChange={setFreakOutRotationKick}
                        />
                      )}
                      <PadSlider
                        id="dial.camera.freakOutRingRadius"
                        label={t("dial.camera.freakOutRingRadius")}
                        value={freakOutRingRadius}
                        min={0}
                        max={mx("freakOutRingRadius")}
                        step={0.5}
                        curve={2}
                        format={(v) => `${v.toFixed(1)}m`}
                        onChange={setFreakOutRingRadius}
                      />
                      <button
                        type="button"
                        onClick={() => setFreakOutViewFixedHeading((v) => !v)}
                        aria-pressed={freakOutViewFixedHeading}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutViewFixedHeading
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutViewFixedHeading")}:{" "}
                        {t(freakOutViewFixedHeading ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutRingLevel((v) => !v)}
                        aria-pressed={freakOutRingLevel}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutRingLevel
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutRingLevel")}:{" "}
                        {t(freakOutRingLevel ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutShowArm((v) => !v)}
                        aria-pressed={freakOutShowArm}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutShowArm
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutShowArm")}:{" "}
                        {t(freakOutShowArm ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutShowFrame((v) => !v)}
                        aria-pressed={freakOutShowFrame}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutShowFrame
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutShowFrame")}:{" "}
                        {t(freakOutShowFrame ? "common.on" : "common.off")}
                      </button>
                      {freakOutShowFrame && (
                        <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
                          <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
                            {t("dial.camera.freakOutFrameColor")}
                          </span>
                          <input
                            type="color"
                            value={freakOutFrameColor}
                            onChange={(e) => setFreakOutFrameColor(e.target.value)}
                            className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => setFreakOutShowTopRing((v) => !v)}
                        aria-pressed={freakOutShowTopRing}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutShowTopRing
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutShowTopRing")}:{" "}
                        {t(freakOutShowTopRing ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutShowHub((v) => !v)}
                        aria-pressed={freakOutShowHub}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutShowHub
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutShowHub")}:{" "}
                        {t(freakOutShowHub ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutSeatsOn((v) => !v)}
                        aria-pressed={freakOutSeatsOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutSeatsOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutSeatsOn")}:{" "}
                        {t(freakOutSeatsOn ? "common.on" : "common.off")}
                      </button>
                      {freakOutSeatsOn && (
                        <>
                          <PadSlider
                            id="dial.camera.freakOutSeatCount"
                            label={t("dial.camera.freakOutSeatCount")}
                            value={freakOutSeatCount}
                            min={1}
                            max={FREAK_OUT_MAX_SEATS}
                            step={1}
                            format={(v) => `${Math.round(v)}`}
                            onChange={(v) => setFreakOutSeatCount(Math.round(v))}
                          />
                          <PadSlider
                            id="dial.camera.freakOutCameraSeat"
                            label={t("dial.camera.freakOutCameraSeat")}
                            value={Math.min(freakOutCameraSeat, freakOutSeatCount)}
                            min={1}
                            max={Math.max(2, freakOutSeatCount)}
                            step={1}
                            format={(v) => `${Math.round(v)} / ${freakOutSeatCount}`}
                            onChange={(v) =>
                              setFreakOutCameraSeat(Math.min(freakOutSeatCount, Math.round(v)))
                            }
                          />
                          <PadSlider
                            id="dial.camera.freakOutSeatPostLength"
                            label={t("dial.camera.freakOutSeatPostLength")}
                            value={freakOutSeatPostLength}
                            min={0.5}
                            max={FREAK_OUT_MAX_SEAT_POST}
                            step={0.1}
                            curve={2}
                            format={(v) => `${v.toFixed(1)}m`}
                            onChange={setFreakOutSeatPostLength}
                          />
                          <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
                            <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
                              {t("dial.camera.freakOutSeatColor")}
                            </span>
                            <input
                              type="color"
                              value={freakOutSeatColor}
                              onChange={(e) => setFreakOutSeatColor(e.target.value)}
                              className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
                            <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
                              {t("dial.camera.freakOutRingColor")}
                            </span>
                            <input
                              type="color"
                              value={freakOutRingColor}
                              onChange={(e) => setFreakOutRingColor(e.target.value)}
                              className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
                            <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
                              {t("dial.camera.freakOutPostColor")}
                            </span>
                            <input
                              type="color"
                              value={freakOutPostColor}
                              onChange={(e) => setFreakOutPostColor(e.target.value)}
                              className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex items-center gap-2 rounded-full border ui-line-1 ui-surface py-1 pl-3 pr-1 backdrop-blur-md">
                            <span className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
                              {t("dial.camera.freakOutArmColor")}
                            </span>
                            <input
                              type="color"
                              value={freakOutArmColor}
                              onChange={(e) => setFreakOutArmColor(e.target.value)}
                              className="h-7 w-9 cursor-pointer rounded-full border ui-line-2 bg-transparent p-0"
                            />
                          </label>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setFreakOutRotationDirection((d) => (d === "cw" ? "ccw" : "cw"))
                        }
                        className="rounded-full border ui-line-2 ui-surface px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted transition active:scale-95"
                      >
                        {t("dial.camera.freakOutRotationDirection")}:{" "}
                        {t(TORNADO_DIRECTION_LABEL_KEYS[freakOutRotationDirection])}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreakOutRotationOscillate((v) => !v)}
                        aria-pressed={freakOutRotationOscillate}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          freakOutRotationOscillate
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.freakOutRotationOscillate")}:{" "}
                        {t(freakOutRotationOscillate ? "common.on" : "common.off")}
                      </button>
                      {freakOutRotationOscillate && (
                        <PadSlider
                          id="dial.camera.freakOutRotationOscillateSpeed"
                          label={t("dial.camera.freakOutRotationOscillateSpeed")}
                          value={freakOutRotationOscillateSpeed}
                          min={0.05}
                          max={5}
                          step={0.05}
                          curve={2}
                          format={(v) => `${v.toFixed(2)}×`}
                          onChange={setFreakOutRotationOscillateSpeed}
                        />
                      )}
                      {freakOutRotationOscillate && (
                        <button
                          type="button"
                          onClick={() => setFreakOutRotationOscillateEveryOther((v) => !v)}
                          aria-pressed={freakOutRotationOscillateEveryOther}
                          className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                            freakOutRotationOscillateEveryOther
                              ? "ui-line-3 ui-tint-2 ui-ink"
                              : "ui-line-2 ui-surface ui-ink-muted"
                          }`}
                        >
                          {t("dial.camera.freakOutRotationOscillateEveryOther")}:{" "}
                          {t(freakOutRotationOscillateEveryOther ? "common.on" : "common.off")}
                        </button>
                      )}
                    </>
                  )}
                  {cameraDrawerTab === "tornado" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTornadoOn((v) => !v)}
                        aria-pressed={tornadoOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          tornadoOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.tornado")}: {t(tornadoOn ? "common.on" : "common.off")}
                      </button>
                      <PadSlider
                        id="dial.camera.tornadoRadius"
                        label={t("dial.camera.tornadoRadius")}
                        value={tornadoRadius}
                        min={0}
                        max={mx("tornadoRadius")}
                        step={5}
                        curve={2}
                        format={(v) => `${v.toFixed(0)}m`}
                        onChange={setTornadoRadius}
                      />
                      <PadSlider
                        id="dial.camera.tornadoSpeed"
                        label={t("dial.camera.tornadoSpeed")}
                        value={tornadoSpeed}
                        min={0}
                        max={mx("tornadoSpeed")}
                        step={0.1}
                        curve={2}
                        format={(v) => `${v.toFixed(2)}×`}
                        onChange={setTornadoSpeed}
                      />
                      <button
                        type="button"
                        onClick={() => setTornadoDirection((d) => (d === "cw" ? "ccw" : "cw"))}
                        className="rounded-full border ui-line-2 ui-surface px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted transition active:scale-95"
                      >
                        {t("dial.camera.tornadoDirection")}:{" "}
                        {t(TORNADO_DIRECTION_LABEL_KEYS[tornadoDirection])}
                      </button>
                      {(cameraMode === "float" ||
                        cameraMode === "swing" ||
                        cameraMode === "bodyflight") && (
                        <PadSlider
                          id="dial.camera.tornadoOpening"
                          label={t("dial.camera.tornadoOpening")}
                          value={tornadoOpening}
                          min={3}
                          max={60}
                          step={0.5}
                          format={(v) => `${v.toFixed(1)}m`}
                          onChange={setTornadoOpening}
                        />
                      )}
                      {(cameraMode === "float" ||
                        cameraMode === "swing" ||
                        cameraMode === "bodyflight") && (
                        <PadSlider
                          id="dial.camera.tornadoCenterDepth"
                          label={t("dial.camera.tornadoCenterDepth")}
                          value={tornadoCenterDepth}
                          min={0}
                          max={100}
                          step={0.5}
                          curve={2}
                          format={(v) => (v > 0 ? `${v.toFixed(1)}m` : t("common.auto"))}
                          onChange={setTornadoCenterDepth}
                        />
                      )}
                      {cameraMode === "float" && (
                        <button
                          type="button"
                          onClick={() =>
                            setTornadoCameraBehavior(
                              (b) =>
                                TORNADO_CAMERA_BEHAVIORS[
                                  (TORNADO_CAMERA_BEHAVIORS.indexOf(b) + 1) %
                                    TORNADO_CAMERA_BEHAVIORS.length
                                ],
                            )
                          }
                          className="rounded-full border ui-line-2 ui-surface px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted transition active:scale-95"
                        >
                          {t("dial.camera.tornadoCameraBehavior")}:{" "}
                          {t(TORNADO_CAMERA_BEHAVIOR_LABEL_KEYS[tornadoCameraBehavior])}
                        </button>
                      )}
                      {cameraMode === "float" && (
                        <button
                          type="button"
                          onClick={() => setTornadoCenterLift((v) => !v)}
                          aria-pressed={tornadoCenterLift}
                          className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                            tornadoCenterLift
                              ? "ui-line-3 ui-tint-2 ui-ink"
                              : "ui-line-2 ui-surface ui-ink-muted"
                          }`}
                        >
                          {t("dial.camera.tornadoCenterLift")}:{" "}
                          {t(tornadoCenterLift ? "common.on" : "common.off")}
                        </button>
                      )}
                      {(cameraMode === "float" ||
                        cameraMode === "swing" ||
                        cameraMode === "bodyflight") && (
                        <>
                        <button
                          type="button"
                          onClick={() => setTornadoAutoResetOn((v) => !v)}
                          aria-pressed={tornadoAutoResetOn}
                          className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                            tornadoAutoResetOn
                              ? "ui-line-3 ui-tint-2 ui-ink"
                              : "ui-line-2 ui-surface ui-ink-muted"
                          }`}
                        >
                          {t("dial.camera.tornadoAutoReset")}:{" "}
                          {t(tornadoAutoResetOn ? "common.on" : "common.off")}
                        </button>
                          {tornadoAutoResetOn && (
                            <PadSlider
                              id="dial.camera.tornadoAutoResetDelay"
                              label={t("dial.camera.tornadoAutoResetDelay")}
                              value={tornadoAutoResetDelay}
                              min={0}
                              max={60}
                              step={0.5}
                              format={(v) => `${v.toFixed(1)}s`}
                              onChange={setTornadoAutoResetDelay}
                            />
                          )}
                          <button
                            type="button"
                            onClick={resetWhirlpoolCycle}
                            className="rounded-full border ui-line-2 ui-surface px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted transition active:scale-95"
                          >
                            {t("dial.camera.tornadoReset")}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setTornadoFollowCenter((v) => !v)}
                        aria-pressed={tornadoFollowCenter}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          tornadoFollowCenter
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.tornadoFollowCenter")}:{" "}
                        {t(tornadoFollowCenter ? "common.on" : "common.off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTornadoCloudOn((v) => !v)}
                        aria-pressed={tornadoCloudOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          tornadoCloudOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.tornadoCloud")}:{" "}
                        {t(tornadoCloudOn ? "common.on" : "common.off")}
                      </button>
                      {tornadoCloudOn && cameraMode !== "float" && (
                        <PadSlider
                          id="dial.camera.tornadoCloudYOffset"
                          label={t("dial.camera.tornadoCloudYOffset")}
                          value={tornadoCloudYOffset}
                          min={-200}
                          max={200}
                          step={5}
                          format={(v) => `${v.toFixed(0)}m`}
                          onChange={setTornadoCloudYOffset}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setTornadoSequenceOn((v) => !v)}
                        aria-pressed={tornadoSequenceOn}
                        className={`rounded-full border px-4 py-1.5 text-[10px] font-light tracking-[0.2em] transition active:scale-95 ${
                          tornadoSequenceOn
                            ? "ui-line-3 ui-tint-2 ui-ink"
                            : "ui-line-2 ui-surface ui-ink-muted"
                        }`}
                      >
                        {t("dial.camera.tornadoSequence")}:{" "}
                        {t(tornadoSequenceOn ? "common.on" : "common.off")}
                      </button>
                      {(tornadoSequenceOn ||
                        (cameraMode === "float" && tornadoCameraBehavior === "down")) && (
                        <PadSlider
                          id="dial.camera.tornadoSequenceDragSpeed"
                          label={t("dial.camera.tornadoSequenceDragSpeed")}
                          value={tornadoSequenceDragSpeed}
                          min={1}
                          max={100}
                          step={1}
                          curve={2}
                          format={(v) => `${v.toFixed(1)}m/s`}
                          onChange={setTornadoSequenceDragSpeed}
                        />
                      )}
                      {tornadoSequenceOn && (
                        <>
                          <PadSlider
                            id="dial.camera.tornadoSequenceDragDuration"
                            label={t("dial.camera.tornadoSequenceDragDuration")}
                            value={tornadoSequenceDragDuration}
                            min={0.5}
                            max={30}
                            step={0.5}
                            format={(v) => `${v.toFixed(1)}s`}
                            onChange={setTornadoSequenceDragDuration}
                          />
                          <PadSlider
                            id="dial.camera.tornadoSequenceStayDuration"
                            label={t("dial.camera.tornadoSequenceStayDuration")}
                            value={tornadoSequenceStayDuration}
                            min={0}
                            max={60}
                            step={0.5}
                            format={(v) => `${v.toFixed(1)}s`}
                            onChange={setTornadoSequenceStayDuration}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setTornadoSequenceExitMode((m) => (m === "outer" ? "lift" : "outer"))
                            }
                            className="rounded-full border ui-line-2 ui-surface px-4 py-1.5 text-[10px] font-light tracking-[0.2em] ui-ink-muted transition active:scale-95"
                          >
                            {t("dial.camera.tornadoSequenceExitMode")}:{" "}
                            {t(TORNADO_SEQUENCE_EXIT_MODE_LABEL_KEYS[tornadoSequenceExitMode])}
                          </button>
                          <PadSlider
                            id="dial.camera.tornadoSequenceExitSpeed"
                            label={t("dial.camera.tornadoSequenceExitSpeed")}
                            value={tornadoSequenceExitSpeed}
                            min={1}
                            max={100}
                            step={1}
                            curve={2}
                            format={(v) => `${v.toFixed(0)}m/s`}
                            onChange={setTornadoSequenceExitSpeed}
                          />
                          {tornadoSequenceExitMode === "lift" && (
                            <>
                              <PadSlider
                                id="dial.camera.tornadoSequenceLiftHeight"
                                label={t("dial.camera.tornadoSequenceLiftHeight")}
                                value={tornadoSequenceLiftHeight}
                                min={5}
                                max={500}
                                step={5}
                                curve={2}
                                format={(v) => `${v.toFixed(0)}m`}
                                onChange={setTornadoSequenceLiftHeight}
                              />
                              <PadSlider
                                id="dial.camera.tornadoSequencePauseDuration"
                                label={t("dial.camera.tornadoSequencePauseDuration")}
                                value={tornadoSequencePauseDuration}
                                min={0}
                                max={30}
                                step={0.5}
                                format={(v) => `${v.toFixed(1)}s`}
                                onChange={setTornadoSequencePauseDuration}
                              />
                            </>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
            <button
              onClick={() => setCameraDrawerOpen((v) => !v)}
              className="rounded-full border ui-line-2 ui-surface px-5 py-2 text-[10px] font-light tracking-[0.35em] ui-ink backdrop-blur-md transition active:scale-95 ui-press"
              aria-label={
                cameraDrawerOpen ? t("hud.cameraDrawer.closeAria") : t("hud.cameraDrawer.openAria")
              }
              aria-expanded={cameraDrawerOpen}
            >
              {cameraDrawerOpen
                ? t("hud.cameraDrawer.closeLabel")
                : cameraDrawerTab === "tornado"
                  ? t("dial.camera.tornado")
                  : cameraDrawerTab === "freakout"
                    ? t("dial.camera.freakOut")
                    : cameraDrawerTab === "torus" ||
                        cameraDrawerTab === "sky" ||
                        cameraDrawerTab === "level"
                      ? t(DRAWER_EXTRA_TAB_LABEL_KEYS[cameraDrawerTab])
                      : t(CAMERA_MODE_LABEL_KEYS[cameraDrawerTab])}
            </button>
          </Movable>
        )}
      </div>

      {/* Interval session HUD: a thin green bar along the very bottom edge
          shows progress through the current FRI/GUNGA interval; a second,
          segmented bar above it (fixed-length sessions only) shows which
          interval of the whole session is current; an optional pill above
          both shows the elapsed/remaining readout. flex-col-reverse stacks
          them bottom-up in that order without needing explicit offsets.
          Deliberately a sibling of the fading HUD wrapper above (like the
          virtual phone below), not nested inside it, so the session stays
          readable at a glance even once idle-fade has hidden the buttons
          and dials. */}
      {intervalSessionOn && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col-reverse">
          <div className="h-1 w-full ui-tint-1">
            <div
              className="h-full bg-emerald-400"
              style={{ width: `${Math.round(intervalProgress * 100)}%` }}
            />
          </div>
          {intervalSessionType === "fixed" && (
            <div className="mb-[3px] flex h-1.5 w-full gap-[2px] px-[2px]">
              {Array.from({ length: intervalCount }).map((_, i) => (
                <div
                  key={i}
                  className={`h-full flex-1 rounded-full ${
                    i < intervalIndex
                      ? "bg-emerald-400"
                      : i === intervalIndex
                        ? "bg-emerald-400/50"
                        : "ui-tint-2"
                  }`}
                />
              ))}
            </div>
          )}
          {intervalShowStats && (
            <div className="mb-2 flex justify-center px-4">
              <span className="rounded-full border ui-line-1 ui-surface px-3 py-1 text-center text-[10px] font-light tracking-[0.15em] ui-ink backdrop-blur-md">
                {t(CAMERA_MODE_LABEL_KEYS[cameraMode])} · {formatClock(curIntervalElapsed)}/
                {formatClock(intervalDuration)} (
                {t("hud.intervalRemaining", { time: formatClock(curIntervalRemaining) })})
                {intervalSessionType === "fixed"
                  ? ` · ${t("hud.intervalFixedLabel", { n: intervalIndex + 1, total: intervalCount })}`
                  : ` · ${t("hud.intervalInfiniteLabel", { n: intervalIndex + 1 })}`}
                {t("hud.totalLabel")}
                {formatClock(intervalElapsedTotal)}
                {totalPlannedDuration !== null
                  ? `/${formatClock(totalPlannedDuration)} (${t("hud.intervalRemaining", { time: formatClock(totalIntervalRemaining!) })})`
                  : ""}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Virtual phone: a floating, draggable, resizable 2D bathOS device
          (not part of the 3D world) used to browse and then "cast" whatever
          it's showing to any TV/mobile display — see VirtualPhone.tsx. Also
          hosts the Fjärrkontroll (remote controller: STRÖM/HÖJD/SVAJ/VÅGRIKT)
          and Skärmar (screen management: edit mode) apps.
          Deliberately a sibling of the fading HUD wrapper above, not nested
          inside it: that wrapper's opacity multiplies down through every
          descendant regardless of the descendant's own opacity/pointer-events,
          so the phone would otherwise visually vanish (while still silently
          receiving clicks) a few seconds after the last touch, even mid-use —
          it manages its own visibility (open/closed) and needs no idle-fade. */}
      {phoneOpen && (
        <VirtualPhone
          onClose={() => setPhoneOpen(false)}
          listDisplays={() => tvManagerRef.current?.listEntries() ?? []}
          onCastNew={(kind, url) => tvManagerRef.current?.addTV(kind, url)}
          onCastTo={(id, url) => tvManagerRef.current?.castTo(id, url)}
          onRemoveAll={() => tvManagerRef.current?.removeAll()}
          settingsPanelProps={settingsPanelProps}
          remoteControllerProps={remoteControllerProps}
          editMode={editMode}
          setEditMode={setEditMode}
        />
      )}

      {/* "Watercraft" camera mode's build/sculpt HUD — see WatercraftRig and
          the cameraMode==="watercraft" wiring throughout this component.
          Rendered last (and so painted on top) so its palette/sliders sit
          above every other HUD element while active. */}
      {cameraMode === "watercraft" && (
        <WatercraftHud
          mode={watercraftMode}
          onModeChange={setWatercraftMode}
          buildAction={watercraftBuildAction}
          onBuildActionChange={setWatercraftBuildAction}
          blockType={watercraftBlockType}
          onBlockTypeChange={setWatercraftBlockType}
          sculptAction={watercraftSculptAction}
          onSculptActionChange={setWatercraftSculptAction}
          brushRadius={watercraftBrushRadius}
          onBrushRadiusChange={setWatercraftBrushRadius}
          brushStrength={watercraftBrushStrength}
          onBrushStrengthChange={setWatercraftBrushStrength}
          blockCount={watercraftBlockCount}
          status={watercraftStatus}
          onExport={() => void watercraftExport()}
          onImportFile={watercraftImportFile}
          onReset={watercraftHandleReset}
          onDone={() => setCameraMode("float")}
        />
      )}
      <ConfirmDialog
        open={watercraftConfirm !== null}
        title={
          watercraftConfirm?.kind === "reset"
            ? "Clear your build?"
            : "Import over your current build?"
        }
        message={
          watercraftConfirm?.kind === "reset"
            ? "This removes every block and sculpted shape. This can't be undone."
            : "If this file is a saved watercraft world, it will replace your current blocks and sculpt. Export first if you want to keep this build."
        }
        confirmLabel={watercraftConfirm?.kind === "reset" ? "Clear" : "Import"}
        cancelLabel="Cancel"
        onCancel={() => setWatercraftConfirm(null)}
        onConfirm={() => {
          if (watercraftConfirm?.kind === "reset") {
            watercraftRigRef.current?.reset();
            setWatercraftStatus("Cleared.");
          } else if (watercraftConfirm?.file) {
            void watercraftRunImport(watercraftConfirm.file);
          }
          setWatercraftConfirm(null);
        }}
      />
      </ViewUiLayer>
      </main>
      {viewAspect !== "screen" && (
        // Escape hatch outside the letterboxed view: a ratio can push the
        // settings button off-screen, so this stays at the real screen corner.
        <button
          type="button"
          data-view-aspect-reset=""
          onClick={resetViewAspect}
          title={t("theme.aspectResetHint")}
          aria-label={t("theme.aspectReset")}
          className="fixed bottom-2 left-2 z-[2147483000] rounded-full border border-white/30 bg-black/60 px-2 py-1 text-[9px] tracking-wider text-white/90 opacity-80 backdrop-blur transition hover:opacity-100 active:scale-95"
          style={{
            marginBottom: "env(safe-area-inset-bottom)",
            marginLeft: "env(safe-area-inset-left)",
          }}
        >
          {t("theme.aspectReset")}
        </button>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Fake "live broadcast" overlay. Simulates streaming to the body's ~28 billion
// cells: pulsing LIVE badge, animated viewer counter, floating reaction
// emojis. Purely presentational — no network, no analytics.
// ---------------------------------------------------------------------------
type Reaction = {
  id: number;
  emoji: string;
  x: number;
  drift: number;
  duration: number;
  scale: number;
};

const REACTION_EMOJIS = [
  "❤️",
  "👍",
  "✨",
  "🌊",
  "💧",
  "🙏",
  "😊",
  "💖",
  "🔥",
  "🫧",
  "☯️",
  "💫",
  "🧘",
  "🥰",
];

function formatViewerCount(n: number, t: (key: string) => string): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} ${t("live.viewerBillion")}`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} ${t("live.viewerMillion")}`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} ${t("live.viewerThousand")}`;
  return `${Math.round(n)}`;
}

function LiveBroadcast() {
  const { t, i18n } = useTranslation();
  // Base ~28 billion cells; wander with correlated random walk so it feels alive.
  const [viewers, setViewers] = useState<number>(28_000_000_000);
  const [likes, setLikes] = useState<number>(0);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const nextIdRef = useRef(1);

  // Viewer count wanders every ~700ms with drift + jitter.
  useEffect(() => {
    let alive = true;
    const tick = () => {
      if (!alive) return;
      setViewers((v) => {
        const drift = (Math.random() - 0.48) * 4_000_000; // small bias upward
        const jitter = (Math.random() - 0.5) * 20_000_000;
        const next = v + drift + jitter;
        // Clamp to ± ~1.5B around 28B so it stays believable.
        return Math.max(26_500_000_000, Math.min(29_500_000_000, next));
      });
    };
    const id = window.setInterval(tick, 700);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  // Likes trickle in.
  useEffect(() => {
    const id = window.setInterval(() => {
      setLikes((l) => l + Math.floor(1 + Math.random() * 40));
    }, 900);
    return () => window.clearInterval(id);
  }, []);

  // Spawn floating reaction emojis on a random cadence.
  useEffect(() => {
    let alive = true;
    let timeoutId: number;
    const spawn = () => {
      if (!alive) return;
      const burst = 1 + Math.floor(Math.random() * 3);
      const created: Reaction[] = [];
      for (let i = 0; i < burst; i++) {
        const id = nextIdRef.current++;
        created.push({
          id,
          emoji: REACTION_EMOJIS[Math.floor(Math.random() * REACTION_EMOJIS.length)],
          x: 60 + Math.random() * 30, // right side column, in vw
          drift: (Math.random() - 0.5) * 16, // vw of horizontal wander
          duration: 4200 + Math.random() * 2600,
          scale: 0.85 + Math.random() * 0.9,
        });
      }
      setReactions((prev) => [...prev, ...created]);
      // Clean up after animation ends.
      created.forEach((r) => {
        window.setTimeout(() => {
          setReactions((prev) => prev.filter((p) => p.id !== r.id));
        }, r.duration + 200);
      });
      timeoutId = window.setTimeout(spawn, 260 + Math.random() * 620);
    };
    timeoutId = window.setTimeout(spawn, 400);
    return () => {
      alive = false;
      window.clearTimeout(timeoutId);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      <style>{`
        @keyframes aq-live-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.55; transform: scale(1.35); }
        }
        @keyframes aq-viewer-blip {
          0%, 100% { opacity: 0.85; }
          50% { opacity: 1; }
        }
        @keyframes aq-reaction-rise {
          0% { transform: translate3d(0, 0, 0) scale(var(--aq-s, 1)); opacity: 0; }
          10% { opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translate3d(var(--aq-dx, 0), -85vh, 0) scale(calc(var(--aq-s, 1) * 1.2)); opacity: 0; }
        }
      `}</style>

      {/* Top-left LIVE badge + viewer count */}
      <div className="absolute left-4 top-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 rounded-md bg-red-600/95 px-2.5 py-1 text-white shadow-lg">
          <span
            className="inline-block h-2 w-2 rounded-full bg-white"
            style={{ animation: "aq-live-pulse 1.4s ease-in-out infinite" }}
            aria-hidden="true"
          />
          <span className="text-[10px] font-bold tracking-[0.25em]">{t("live.badge")}</span>
        </div>
        <div
          className="flex items-center gap-1.5 rounded-md ui-surface-strong px-2 py-1 ui-ink backdrop-blur-sm"
          style={{ animation: "aq-viewer-blip 2.6s ease-in-out infinite" }}
        >
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span className="text-[11px] font-medium tabular-nums tracking-wide">
            {formatViewerCount(viewers, t)}
          </span>
          <span className="text-[9px] ui-ink-muted">{t("live.cellsUnit")}</span>
        </div>
        <div className="rounded-md ui-surface px-2 py-1 text-[10px] ui-ink backdrop-blur-sm">
          {t("live.followerFlow")}
        </div>
      </div>

      {/* Bottom-left engagement counter */}
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+8rem)] right-4 flex items-center gap-1.5 rounded-full ui-surface-strong px-2.5 py-1 ui-ink backdrop-blur-sm">
        <span className="text-sm leading-none">❤️</span>
        <span className="text-[11px] font-medium tabular-nums">
          {likes.toLocaleString(i18n.language)}
        </span>
      </div>

      {/* Floating reactions rising from the bottom-right */}
      <div className="absolute inset-0 overflow-hidden">
        {reactions.map((r) => (
          <span
            key={r.id}
            className="absolute select-none"
            style={
              {
                left: `${r.x}vw`,
                bottom: "6rem",
                fontSize: "26px",
                filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.4))",
                animation: `aq-reaction-rise ${r.duration}ms ease-out forwards`,
                ["--aq-dx" as string]: `${r.drift}vw`,
                ["--aq-s" as string]: r.scale,
              } as React.CSSProperties
            }
            aria-hidden="true"
          >
            {r.emoji}
          </span>
        ))}
      </div>
    </div>
  );
}
