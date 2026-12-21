import type { CapacitorConfig } from "@capacitor/cli";

// Ships the built web app (see scripts/capacitor-snapshot-shell.mjs and the
// `build:capacitor` npm script) as an installable, fully offline Android
// app for Google Play. webDir has no `server.url` set, so Capacitor loads
// everything — the app shell and every scene/environment/audio asset under
// public/ — straight out of the APK's bundled assets; no network is needed
// to launch or run the core experience. See CAPACITOR_APP.md.
const config: CapacitorConfig = {
  // The Soarfulness flavor's id. Every Android product flavor sets its own
  // applicationId in android/app/build.gradle (Aquafulness is
  // se.aquafulness.app.gen09); this one only names the Capacitor project.
  // Distinct from native/'s `se.aquafulness.app.gen7` and from the
  // aqua-wave-dream sibling fork's Capacitor app — despite sharing origin,
  // Soartify/soarfulness and drsounds/aqua-wave-dream ship as two separate
  // Play Store listings with their own package identity and signing key
  // (see CAPACITOR_APP.md's "Play Store signing").
  appId: "se.soarfulness.app.gen8",
  appName: "Soarfulness",
  webDir: ".output/public",
  server: {
    // https (not the default `capacitor://`) so relative fetches the web
    // app already makes (e.g. same-origin API-style calls) keep working
    // exactly as they do on the actual deployed site.
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    // Fullscreen: Capacitor's built-in SystemBars plugin shows the status and
    // navigation bars when it loads unless told otherwise, which undid the
    // immersive mode. MainActivity.hideSystemBars() keeps them hidden after
    // that (swipe from an edge to peek). See CAPACITOR_APP.md's "Fullscreen".
    SystemBars: {
      hidden: true,
    },
    // Native LiveUpdatePlugin (android/.../LiveUpdatePlugin.java): pulls the
    // web app currently deployed here into the app in the background and
    // switches to it on the next launch, so web-only changes reach installed
    // apps without a new Play Store release — and stay usable offline. The
    // bundled copy above stays the fallback. See CAPACITOR_APP.md's
    // "Live updates".
    LiveUpdate: {
      // The site's /native bundle: built like the APK's, without web-only apps.
      url: "https://soarfulness.app.spacify.se/native",
    },
  },
};

export default config;
