// Which product edition (SKU, see skus.ts) the Android app was built as.
//
// Every Android product flavor (android/app/build.gradle `productFlavors`)
// loads the same web bundle, so the flavor can't be baked in at build time.
// MainActivity appends `AppEdition/<flavor>` to the WebView's user agent
// before the page loads instead, and this reads it back synchronously, in
// time for the app flags in catalog.ts. Browsers and the PWA have no such
// tag and fall back to VITE_APP_SKU.

const EDITION_RE = /(?:^|\s)AppEdition\/([a-z0-9-]+)/i;

/** The edition id in a user agent string, lower case, or undefined. */
export function editionFromUserAgent(userAgent: string | undefined): string | undefined {
  const m = userAgent ? EDITION_RE.exec(userAgent) : null;
  return m ? m[1].toLowerCase() : undefined;
}

/** The edition this page runs as, from the WebView's user agent. */
export function currentEdition(): string | undefined {
  return typeof navigator === "undefined" ? undefined : editionFromUserAgent(navigator.userAgent);
}
