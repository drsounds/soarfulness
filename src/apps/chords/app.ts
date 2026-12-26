import { defineApp, type AppManifest } from "@/core/apps/types";
import { ChordsRuntime } from "./ChordsRuntime";
import manifest from "./manifest.json";
import { CHORDS_DEFAULTS, CHORDS_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: CHORDS_DEFAULTS, keys: CHORDS_SETTING_KEYS },
  createRuntime: () => new ChordsRuntime(),
});
