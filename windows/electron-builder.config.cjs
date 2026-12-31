// electron-builder config for the Microsoft Store (AppX/MSIX) packages.
// One package per edition: set EDITION (aquafulness by default). The Store
// identity comes from environment variables, which the workflow fills from
// repository variables (see README.md in this folder):
//
//   MSSTORE_IDENTITY_NAME            Package/Identity/Name from Partner Center
//   MSSTORE_PUBLISHER                Package/Identity/Publisher (CN=...)
//   MSSTORE_PUBLISHER_DISPLAY_NAME   Package/Properties/PublisherDisplayName
//   APP_VERSION                      x.y.z; the package version is x.y.z.0
//
// Without them it still builds, with test identity values, for a local try.
"use strict";

const EDITIONS = {
  aquafulness: {
    productName: "Aquafulness",
    description: "Aquafulness",
    backgroundColor: "#C2468E",
    defaultIdentityName: "Spacify.Aquafulness",
  },
};

const edition = (process.env.EDITION || "aquafulness").toLowerCase();
const e = EDITIONS[edition];
if (!e) {
  throw new Error(`Unknown EDITION "${edition}". Known: ${Object.keys(EDITIONS).join(", ")}`);
}

const env = (name) => (process.env[name] || "").trim() || undefined;
const identityName = env("MSSTORE_IDENTITY_NAME") || e.defaultIdentityName;

/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId: `se.${edition}.windows`,
  productName: e.productName,
  directories: {
    output: `dist/${edition}`,
    buildResources: `build/${edition}`,
  },
  extraMetadata: {
    name: edition,
    productName: e.productName,
    version: env("APP_VERSION") || "1.0.0",
    edition,
  },
  files: ["main.cjs", "package.json", { from: `build/${edition}`, to: ".", filter: ["icon.png"] }],
  // The web bundle stays outside the asar: thousands of assets, read as
  // plain files by main.cjs's app:// handler.
  extraResources: [{ from: "web", to: "web" }],
  asar: true,
  // Store builds update through the Store, not electron-updater.
  publish: null,
  win: {
    icon: `build/${edition}/icon.png`,
    target: [{ target: "appx", arch: ["x64", "arm64"] }],
  },
  appx: {
    identityName,
    applicationId: e.productName,
    displayName: e.productName,
    publisher: env("MSSTORE_PUBLISHER"),
    publisherDisplayName: env("MSSTORE_PUBLISHER_DISPLAY_NAME") || "Spacify",
    backgroundColor: e.backgroundColor,
    languages: ["en-US", "sv-SE"],
    capabilities: ["runFullTrust", "internetClient", "microphone", "webcam"],
    // Windows 10 1809+: WebView2-era baseline, needed for MSIX on Store.
    minVersion: "10.0.17763.0",
    maxVersionTested: "10.0.26100.0",
    artifactName: `${e.productName}-\${version}-\${arch}.\${ext}`,
  },
};
