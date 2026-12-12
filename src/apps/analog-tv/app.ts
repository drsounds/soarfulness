import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { ANALOG_TV_DEFAULTS, ANALOG_TV_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: ANALOG_TV_DEFAULTS, keys: ANALOG_TV_SETTING_KEYS },
});
