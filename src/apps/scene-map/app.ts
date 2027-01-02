import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { SCENE_MAP_DEFAULTS, SCENE_MAP_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: SCENE_MAP_DEFAULTS, keys: SCENE_MAP_SETTING_KEYS },
});
