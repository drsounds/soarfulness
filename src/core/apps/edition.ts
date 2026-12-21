// Which product edition this page runs as: Soarfulness (every app),
// Aquafulness (swimming only, see skus.ts) or Roamnium (the adventure
// docugame; every app for now).
//
// Each edition has its own Android product flavor (android/app/build.gradle
// `productFlavors`) and its own site, which is also where that flavor pulls
// its live updates from. Both run this same web code, so the edition is
// read at runtime, synchronously, in time for the app flags in catalog.ts:
//
// 1. In the Android app, MainActivity appends `AppEdition/<flavor>` to the
//    WebView's user agent before the page loads (EditionConfig.java).
// 2. In a browser, the site's host name picks it (aquafulness.app.spacify.se
//    and app.aquafulness.se are Aquafulness, roamnium.app.spacify.se is
//    Roamnium).
// 3. Otherwise the build's VITE_APP_EDITION, which each Docker image sets
//    (Dockerfile ARG APP_EDITION), so an image serves its edition on any
//    domain, also the server render.
// 4. Anywhere else (localhost, previews) there is no edition and the build's
//    VITE_APP_SKU applies.

export type Edition = {
  id: string;
  /** Display name, as on the Android launcher. */
  name: string;
  /** The SKU (skus.ts) with this edition's apps. */
  sku: string;
  /** The site shared links point at (PUBLIC_APP_URL) and App Links open. */
  publicUrl: string;
  /**
   * Where the Android flavor pulls live updates from (R.string.live_update_url):
   * the site's /native bundle, built like the APK's (web-only apps left out).
   */
  updateUrl: string;
  /** The Android flavor's applicationId (its Play Store listing). */
  androidAppId: string;
  /** Other hosts that also serve this edition (aliases, older domains). */
  otherHosts?: readonly string[];
};

export const EDITIONS: Readonly<Record<string, Edition>> = {
  soarfulness: {
    id: "soarfulness",
    name: "Soarfulness",
    sku: "full",
    publicUrl: "https://soarfulness.app.spacify.se",
    updateUrl: "https://soarfulness.app.spacify.se/native",
    androidAppId: "se.soarfulness.app.gen8",
    otherHosts: ["soarfulness.lovable.app"],
  },
  aquafulness: {
    id: "aquafulness",
    name: "Aquafulness",
    sku: "aquafulness",
    publicUrl: "https://app.aquafulness.se",
    updateUrl: "https://app.aquafulness.se/native",
    androidAppId: "se.aquafulness.app.gen09",
    otherHosts: ["aquafulness.app.spacify.se"],
  },
  // The surrealistic adventure docugame. Every app for now; its own scenes,
  // sequences and dialog come later (then likely its own SKU).
  roamnium: {
    id: "roamnium",
    name: "Roamnium",
    sku: "full",
    publicUrl: "https://roamnium.app.spacify.se",
    updateUrl: "https://roamnium.app.spacify.se/native",
    androidAppId: "se.roamnium.app",
  },
};

/** The edition used when nothing names one (shared links, Play listing). */
export const DEFAULT_EDITION = "soarfulness";

const EDITION_RE = /(?:^|\s)AppEdition\/([a-z0-9-]+)/i;

/** The edition id in a user agent string, lower case, or undefined. */
export function editionFromUserAgent(userAgent: string | undefined): string | undefined {
  const m = userAgent ? EDITION_RE.exec(userAgent) : null;
  return m ? m[1].toLowerCase() : undefined;
}

/** The edition whose site is `host` (e.g. "aquafulness.app.spacify.se"), or undefined. */
export function editionFromHost(host: string | undefined): string | undefined {
  if (!host) return undefined;
  const h = host.toLowerCase().replace(/:\d+$/, "");
  return Object.values(EDITIONS).find(
    (e) => new URL(e.publicUrl).hostname === h || e.otherHosts?.includes(h),
  )?.id;
}

/** The edition the build was made for (VITE_APP_EDITION), if it names a known one. */
export function buildEdition(): string | undefined {
  const id = (import.meta.env?.VITE_APP_EDITION as string | undefined)?.trim().toLowerCase();
  return id && EDITIONS[id] ? id : undefined;
}

/**
 * The edition this page runs as: the WebView's user agent tag, else the
 * site's host, else the build's VITE_APP_EDITION.
 */
export function currentEdition(): string | undefined {
  const fromBrowser =
    typeof navigator === "undefined"
      ? undefined
      : (editionFromUserAgent(navigator.userAgent) ??
        (typeof location === "undefined" ? undefined : editionFromHost(location.host)));
  return fromBrowser ?? buildEdition();
}

/** The SKU for an edition id: its own SKU, or undefined for unknown ids. */
export function editionSku(edition: string | undefined): string | undefined {
  return edition ? EDITIONS[edition]?.sku : undefined;
}

/** The edition record for this page, falling back to Soarfulness. */
export function currentEditionInfo(): Edition {
  return EDITIONS[currentEdition() ?? ""] ?? EDITIONS[DEFAULT_EDITION];
}
