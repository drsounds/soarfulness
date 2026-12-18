import { defineApp, type AppManifest } from "@/core/apps/types";
import { AirResistanceRuntime } from "./AirResistanceRuntime";
import manifest from "./manifest.json";
import { AIR_RESISTANCE_DEFAULTS, AIR_RESISTANCE_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: AIR_RESISTANCE_DEFAULTS, keys: AIR_RESISTANCE_SETTING_KEYS },
  createRuntime: () => new AirResistanceRuntime(),
});
