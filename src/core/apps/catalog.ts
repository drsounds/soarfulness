import { Capacitor } from "@capacitor/core";
import { createAppFlags } from "./appFlags";
import { currentEdition, editionSku } from "./edition";
import { AppRegistry } from "./registry";
import type { AnyAppDefinition } from "./types";

// The installed apps: every src/apps/*/app.ts, picked up by Vite's
// import.meta.glob at build time, so adding an app is adding a folder.
// Manifests and settings are small and loaded eagerly; heavy runtime code
// stays behind each app's createRuntime and can move to dynamic imports
// later without changing this file's API.

const modules = import.meta.glob<{ default: AnyAppDefinition | null }>("../../apps/*/app.ts", {
  eager: true,
});

// A web-only app's app.ts is a null stand-in in native builds
// (scripts/vite-plugin-web-only-apps.ts), so it is simply not installed.
export const appRegistry = new AppRegistry(
  Object.values(modules)
    .map((m) => m.default)
    .filter((d): d is AnyAppDefinition => d !== null),
);

// Which of the installed apps are on: the build's edition (the Android
// flavor or the site's host, see edition.ts, else VITE_APP_SKU; then VITE_APPS_ENABLED,
// VITE_APPS_DISABLED) minus what the user switched off.
export const appFlags = createAppFlags(
  appRegistry,
  import.meta.env,
  typeof window === "undefined" ? undefined : window.localStorage,
  editionSku(currentEdition()),
  // Inside the native app, web-only apps stay off even when a bundle that
  // has them arrives (a live update from the web site).
  Capacitor.isNativePlatform()
    ? appRegistry
        .list()
        .filter((a) => a.manifest.webOnly)
        .map((a) => a.manifest.id)
    : [],
);

if (import.meta.env.DEV) {
  const problems = appRegistry.validate();
  if (problems.length)
    console.error(`[apps] ${problems.length} problem(s):\n${problems.join("\n")}`);
}
