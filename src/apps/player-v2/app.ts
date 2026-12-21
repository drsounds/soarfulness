import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";
import { PlayerV2Runtime } from "./PlayerV2Runtime";
import { PLAYER_V2_DEFAULTS, PLAYER_V2_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: PLAYER_V2_DEFAULTS, keys: PLAYER_V2_SETTING_KEYS },
  createRuntime: (ctx) => new PlayerV2Runtime(ctx),
});
