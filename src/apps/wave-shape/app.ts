import { defineApp, type AppManifest } from "@/core/apps/types";
import { WaveShapeRuntime } from "./WaveShapeRuntime";
import manifest from "./manifest.json";
import { WAVE_SHAPE_DEFAULTS, WAVE_SHAPE_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: WAVE_SHAPE_DEFAULTS, keys: WAVE_SHAPE_SETTING_KEYS },
  createRuntime: () => new WaveShapeRuntime(),
});
