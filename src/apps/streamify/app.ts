import { defineApp, type AppManifest } from "@/core/apps/types";
import { StreamifyRuntime } from "./StreamifyRuntime";
import manifest from "./manifest.json";
import { STREAMIFY_DEFAULTS, STREAMIFY_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: STREAMIFY_DEFAULTS, keys: STREAMIFY_SETTING_KEYS },
  createRuntime: () => new StreamifyRuntime(),
});
