/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute, setCatchHandler } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();

// Kept in a variable: injectManifest replaces exactly one `self.__WB_MANIFEST`.
const PRECACHE_MANIFEST = self.__WB_MANIFEST;
precacheAndRoute(PRECACHE_MANIFEST);
cleanupOutdatedCaches();

const HTML_CACHE = "aquafulness-html";

// The navigation route below falls back to the last HTML cached for that
// exact URL whenever the network is slow (over 4 s) or offline. That HTML
// names the hashed /assets/*.js of whatever build was live when it was
// cached, and the CacheFirst asset route still holds those old files for up
// to 30 days, so the fallback booted that old build in full: the app
// "regressed" to an earlier version now and then, typically on a link or
// query string not opened for a while (each URL has its own cache entry).
// Once this build's worker takes over, drop every cached page that points at
// a script this build doesn't have; the next successful load re-caches it.
const SCRIPT_REF = /["'(]\/(assets\/[^"'()?#\s]+\.js)/g;

async function pruneHtmlFromOtherBuilds() {
  const current = new Set(
    PRECACHE_MANIFEST.map((entry) => (typeof entry === "string" ? entry : entry.url)).map(
      (url) => new URL(url, self.location.href).pathname,
    ),
  );
  // Nothing to compare against (shouldn't happen): leave the cache alone.
  if (![...current].some((path) => path.startsWith("/assets/"))) return;
  const cache = await caches.open(HTML_CACHE);
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    const html = response ? await response.text() : "";
    const stale = [...html.matchAll(SCRIPT_REF)].some((m) => !current.has(`/${m[1]}`));
    if (!response || stale) await cache.delete(request);
  }
}

self.addEventListener("activate", (event) => {
  event.waitUntil(pruneHtmlFromOtherBuilds().catch(() => {}));
});

registerRoute(
  ({ request, url }) =>
    request.mode === "navigate" &&
    !/^\/~oauth/.test(url.pathname) &&
    !/^\/api\//.test(url.pathname),
  new NetworkFirst({ cacheName: HTML_CACHE, networkTimeoutSeconds: 4 }),
);

// "audio" covers the recorded water-sound tracks (played via `new
// Audio(url)` in routes/index.tsx) — without it, ocean.m4a/water-simple.m4a
// and the CDN-hosted "advanced" track fall through uncached like the
// scenes/environments/surfaces catalogs below did before they got their own
// route, and never work offline.
registerRoute(
  ({ request, sameOrigin }) =>
    sameOrigin &&
    ["style", "script", "worker", "image", "font", "audio"].includes(request.destination),
  new CacheFirst({
    cacheName: "aquafulness-assets",
    plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
);

// Basic Pitch's model (NYNNA) is fetched by its worker, so it has none either.
registerRoute(
  ({ sameOrigin, url }) => sameOrigin && /^\/assets\/.+\.(bin|json)$/.test(url.pathname),
  new CacheFirst({
    cacheName: "aquafulness-assets",
    plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
);

// THEREMIN's hand and background models and their WebAssembly are fetched by
// MediaPipe, so they have no `request.destination` either. Their names are
// hashed; they are kept from the first time the theremin is played.
registerRoute(
  ({ sameOrigin, url }) => sameOrigin && /^\/assets\/.+\.(wasm|task|tflite)$/.test(url.pathname),
  new CacheFirst({
    cacheName: "aquafulness-assets",
    plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
);

// Scene/environment/surface catalogs, manifests, and .glb/.gltf models —
// all bundled per-app under /apps/ (see src/lib/appCatalog.ts) — are loaded
// with plain fetch()/GLTFLoader rather than <img>/<script> tags, so the
// browser reports no `request.destination` for them and they'd otherwise
// fall through the rule above uncached. Cache them by path instead.
//
// Both cache names above are also written to directly (not just through
// these routes) by useOfflinePrecache (src/hooks/use-offline-precache.ts),
// which eagerly downloads every entry in every installed app's catalog —
// plus those audio tracks — into these same caches the first time the app
// runs as an installed/standalone PWA, rather than waiting for the player to
// visit each one before it becomes available offline. A plain browser tab
// still gets these routes' lazy per-visit caching, just not that eager bulk
// download.
//
// The list of apps itself comes from the network when there is one, so that
// an app added in a new version shows up for returning players too.
registerRoute(
  ({ sameOrigin, url }) => sameOrigin && url.pathname === "/apps/apps.json",
  new NetworkFirst({ cacheName: "aquafulness-content", networkTimeoutSeconds: 4 }),
);
registerRoute(
  ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/apps/"),
  new CacheFirst({
    cacheName: "aquafulness-content",
    plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
);

// The optional assets app's models and images (src/apps/assets), in
// Spacify's public media bucket. An upload never changes under its address,
// so what has been shown once works offline from then on.
registerRoute(
  ({ url }) => url.pathname.startsWith("/storage/v1/object/public/media/"),
  new CacheFirst({
    cacheName: "aquafulness-remote-assets",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// The NetworkFirst navigation rule above already serves the last
// successfully cached "/" once offline — but the very first time a client
// ever goes offline, before any navigation has succeeded and been cached,
// both the network and the cache miss and its strategy throws. Left
// uncaught, that failure surfaces to the browser as a failed top-level
// navigation, which standalone/installed PWA shells treat as "not
// connected": they show their own offline interstitial and silently retry
// the navigation on a timer, which looks like the app repeatedly reloading
// with nothing ever rendering. Returning an actual Response here instead
// means the navigation always resolves to something, so there's nothing
// left for the OS shell to retry.
const OFFLINE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Aquafulness — Offline</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #050b16; color: #e6f0fa; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 24rem; width: 100%; text-align: center; }
      h1 { font-size: 1.1rem; font-weight: 500; margin: 0 0 0.5rem; }
      p { color: #9fb4c9; margin: 0 0 1.5rem; }
      button { padding: 0.6rem 1.25rem; border-radius: 999px; font: inherit; cursor: pointer; border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08); color: inherit; }
      button:active { background: rgba(255,255,255,0.15); }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>You're offline</h1>
      <p>This page hasn't loaded yet, so there's nothing saved to show offline. Connect to the internet once and it'll be available offline afterward.</p>
      <button onclick="location.reload()">Try again</button>
    </div>
  </body>
</html>`;

setCatchHandler(async ({ request }) => {
  if (request.destination === "document") {
    return new Response(OFFLINE_HTML, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
  return Response.error();
});
