// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { execFileSync } from "node:child_process";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { liveUpdateManifest } from "./scripts/vite-plugin-live-update-manifest";
import { webOnlyApps } from "./scripts/vite-plugin-web-only-apps";

const getGitCommit = () => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

const buildInfo = {
  buildNumber: process.env.VITE_BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || "local",
  commit: process.env.VITE_COMMIT_HASH || process.env.GITHUB_SHA || getGitCommit(),
  builtAt: new Date().toISOString(),
};

const lovableConfig = defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: { __BUILD_INFO__: JSON.stringify(buildInfo) },
    server: {
      allowedHosts: [
        "soarfulness.app.spacify.se",
        "aquafulness.app.spacify.se",
        "app.aquafulness.se",
      ],
    },
    plugins: [
      // Native builds (EXCLUDE_WEB_ONLY_APPS=1, set by build:capacitor) leave
      // apps marked "webOnly" out of the bundle.
      webOnlyApps(),
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        // A hand-written source (src/sw.ts) rather than the declarative
        // `workbox` config generateSW mode takes: its `runtimeCaching` API
        // can't express a graceful fallback for the case where a navigation
        // misses both network and cache (e.g. a client's very first ever
        // offline visit) — that always throws, which standalone/installed
        // PWA shells treat as "not connected" and silently retry, looking
        // like the app endlessly reloading. src/sw.ts adds a
        // setCatchHandler for that instead of just letting it throw.
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        // Nitro's multi-environment build (client/ssr/nitro) doesn't expose
        // a single `build.outDir` VitePWA can resolve on its own — left
        // unset it writes sw.js to a stray top-level dist/ that nothing
        // ever serves or deploys, so the service worker (and everything
        // that depends on it, including all offline caching) silently
        // 404s in production. `.output/public` is where Nitro actually
        // places static/public assets for every deploy target this repo
        // uses (confirmed for both the Cloudflare Workers default and the
        // node-server preset the Dockerfile builds with).
        outDir: ".output/public",
        // The main app chunk grew past vite-plugin-pwa's default 2 MiB
        // precache limit (index-*.js was 2.12 MB after the GLB decorations
        // landed), which fails the whole build. Raise it so the app shell
        // stays precached for offline use.
        // The VOICE on-device LLM worker (apps/voice/llm/llmWorker.ts, ~6 MB
        // of WebLLM) is left out of the precache, so installing the app does
        // not download it for everyone: src/sw.ts's "worker" route caches it
        // the first time the LLM interpreter is switched on. THEREMIN's MediaPipe
        // files (vision_*) are left out the same way, until it is first played.
        injectManifest: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globIgnores: [
            "**/node_modules/**/*",
            "**/llmWorker-*.js",
            "**/basicPitchWorker-*.js",
            "**/vision_*",
          ],
        },
        manifest: {
          name: "Aquafulness",
          short_name: "Aquafulness",
          description: "Meditative WebGL ocean where you drift on the waves.",
          theme_color: "#050b16",
          background_color: "#050b16",
          display: "standalone",
          orientation: "any",
          start_url: "/",
          scope: "/",
          icons: [
            { src: "/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
          ],
        },
      }),
      // Lists every built file (with its hash) at /capacitor-live-update.json
      // so the Capacitor Android app can update its bundled copy of the web
      // app from the deployed site — see CAPACITOR_APP.md's "Live updates".
      liveUpdateManifest(),
    ],
  },
});

// Vite 8 resolves tsconfig paths natively. Lovable's config still adds
// vite-tsconfig-paths, which accounted for ~89% of plugin time in CI builds,
// so swap it for `resolve.tsconfigPaths`.
const isTsconfigPathsPlugin = (plugin: unknown): boolean =>
  !!plugin &&
  typeof plugin === "object" &&
  (plugin as { name?: string }).name === "vite-tsconfig-paths";

const withoutTsconfigPathsPlugin = (plugins: unknown): unknown =>
  Array.isArray(plugins)
    ? plugins.filter((p) => !isTsconfigPathsPlugin(p)).map(withoutTsconfigPathsPlugin)
    : plugins;

export default async (env: Parameters<typeof lovableConfig>[0]) => {
  const config = await lovableConfig(env);
  return {
    ...config,
    plugins: withoutTsconfigPathsPlugin(config.plugins) as typeof config.plugins,
    resolve: { ...config.resolve, tsconfigPaths: true },
  };
};
