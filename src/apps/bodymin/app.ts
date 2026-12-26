import { defineApp, type AppManifest } from "@/core/apps/types";
import { BodyminRuntime } from "./BodyminRuntime";
import manifest from "./manifest.json";
import { BODYMIN_DEFAULTS, BODYMIN_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: BODYMIN_DEFAULTS, keys: BODYMIN_SETTING_KEYS },
  createRuntime: () => new BodyminRuntime(),
});
