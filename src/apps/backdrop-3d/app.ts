import { defineApp, type AppManifest } from "@/core/apps/types";
import { Backdrop3dRuntime } from "./Backdrop3dRuntime";
import manifest from "./manifest.json";
import { BACKDROP_3D_DEFAULTS, BACKDROP_3D_SETTING_KEYS } from "./settings";

export default defineApp({
  manifest: manifest as AppManifest,
  settings: { defaults: BACKDROP_3D_DEFAULTS, keys: BACKDROP_3D_SETTING_KEYS },
  createRuntime: (ctx) => new Backdrop3dRuntime(ctx),
});
