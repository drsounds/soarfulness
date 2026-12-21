import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { SCENE_TRANSFORM_DEFAULTS, SCENE_TRANSFORM_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: SCENE_TRANSFORM_DEFAULTS, keys: SCENE_TRANSFORM_SETTING_KEYS },
});
