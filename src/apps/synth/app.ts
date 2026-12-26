import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { SYNTH_DEFAULTS, SYNTH_SETTING_KEYS } from "./settings";
import { SynthRuntime } from "./SynthRuntime";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: SYNTH_DEFAULTS, keys: SYNTH_SETTING_KEYS },
  createRuntime: () => new SynthRuntime(),
});
