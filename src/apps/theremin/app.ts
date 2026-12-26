import { defineApp, type AppManifest } from "@/core/apps/types";
import { ThereminRuntime } from "./ThereminRuntime";
import manifest from "./manifest.json";
import { THEREMIN_DEFAULTS, THEREMIN_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: THEREMIN_DEFAULTS, keys: THEREMIN_SETTING_KEYS },
  // Draws over the finished picture, not in the 3D scene, so it has no use for the scene.
  createRuntime: () => new ThereminRuntime(),
});
