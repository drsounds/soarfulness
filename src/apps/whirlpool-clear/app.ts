import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { WHIRLPOOL_CLEAR_DEFAULTS, WHIRLPOOL_CLEAR_SETTING_KEYS } from "./settings";
import { WhirlpoolClearRuntime } from "./WhirlpoolClearRuntime";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: WHIRLPOOL_CLEAR_DEFAULTS, keys: WHIRLPOOL_CLEAR_SETTING_KEYS },
  createRuntime: () => new WhirlpoolClearRuntime(),
});
