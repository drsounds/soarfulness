import type { Sku } from "./flags";

// The product editions (SKUs). A SKU is a named set of apps that are on:
// build with VITE_APP_SKU=<id> to ship that edition. Add an edition by
// adding an entry here; list the apps it keeps in `enabled` (dependencies
// come along automatically) or the ones it drops in `disabled`.
//
// The Android app ships one product flavor per edition (android/app/
// build.gradle `productFlavors`). The flavor tags the WebView's user agent
// with `AppEdition/<id>` and core/apps/edition.ts picks the SKU from it, so
// one web bundle (and one live update) serves every flavor.

export const SKUS: Readonly<Record<string, Sku>> = {
  full: {
    id: "full",
    description: "Every app (the default edition, Soarfulness).",
  },
  aquafulness: {
    id: "aquafulness",
    description:
      "Aquafulness: swimming only. No other camera modes, no whirlpool (tornado, streams and whirlpools) and no hood.",
    // A deny list, so new apps show up in Aquafulness too unless added here.
    disabled: [
      // Camera modes other than SIMMARE (swimmer) and the features on top of them.
      "fly",
      "swing",
      "bodyflight",
      "watercraft",
      "ride",
      // Whirlpools: the VIRVEL tornado and scene streams / whirlpools.
      "tornado",
      "streamify",
      // Clothing.
      "hood",
    ],
  },
};

export const DEFAULT_SKU = "full";
