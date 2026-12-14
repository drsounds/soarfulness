import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";

// No settings slice and no scene runtime: the shortcut layout is per device
// (its own localStorage key, see config.ts), like the settings layout, and
// travels as its own export file rather than inside presets or bath links.
export default defineApp({
  manifest: manifest as AppManifest,
});
