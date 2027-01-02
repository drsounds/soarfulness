import { defineApp, type AppManifest } from "@/core/apps/types";
import manifest from "./manifest.json";

// ASSETS: levels and environments published in Spacify. Its on/off choice is
// kept on the device (remoteAssets.ts), so it has no slice of `Persisted`; the
// scene and skybox loaders in routes/index.tsx show what useAssets() returns.
export default defineApp({
  manifest: manifest as AppManifest,
});
