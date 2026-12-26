import { defineApp, type AppManifest } from "@/core/apps/types";
import { HumRuntime } from "./HumRuntime";
import manifest from "./manifest.json";
import { HUM_DEFAULTS, HUM_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: HUM_DEFAULTS, keys: HUM_SETTING_KEYS },
  createRuntime: () => new HumRuntime(),
});
