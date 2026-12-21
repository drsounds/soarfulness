import { defineApp, type AppManifest } from "@/core/apps/types";
import { CameraViewsRuntime } from "./CameraViewsRuntime";
import manifest from "./manifest.json";
import { CAMERA_VIEWS_DEFAULTS, CAMERA_VIEWS_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: CAMERA_VIEWS_DEFAULTS, keys: CAMERA_VIEWS_SETTING_KEYS },
  createRuntime: () => new CameraViewsRuntime(),
});
