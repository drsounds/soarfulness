import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { COLLISION_DEFAULTS, COLLISION_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: COLLISION_DEFAULTS, keys: COLLISION_SETTING_KEYS },
});
