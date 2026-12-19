// 3D clouds settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

import { DEFAULT_CLOUD_STYLE, type Cloud3dStyle, type CustomCloudLayer } from "./cloudLayers";

export type Clouds3dSettings = {
  // 3D-MOLN: volumetric puff clouds on top of each flat layer — bottom (only
  // when BOTTEN is MOLN), mid-water and sky. See apps/clouds-3d/clouds3d.ts.
  // Each layer's style can show its puffs without the flat layer
  // (`standalone`), and sets size, amount, colors, shading and a painted
  // structure map.
  bottomClouds3d: boolean;
  midClouds3d: boolean;
  skyClouds3d: boolean;
  /** 3D puffs in VÄRLDSGRÄNS's INFINITE CLOUD LAYERS too. */
  extendClouds3d: boolean;
  bottomClouds3dStyle: Cloud3dStyle;
  midClouds3dStyle: Cloud3dStyle;
  skyClouds3dStyle: Cloud3dStyle;
  extendClouds3dStyle: Cloud3dStyle;
  /** MOLNLAGER: the user's own cloud layers, added and removed freely. */
  clouds3dLayers: CustomCloudLayer[];
};

export const CLOUDS_3D_DEFAULTS: Clouds3dSettings = {
  bottomClouds3d: false,
  midClouds3d: false,
  skyClouds3d: false,
  extendClouds3d: false,
  bottomClouds3dStyle: DEFAULT_CLOUD_STYLE,
  midClouds3dStyle: DEFAULT_CLOUD_STYLE,
  skyClouds3dStyle: DEFAULT_CLOUD_STYLE,
  extendClouds3dStyle: DEFAULT_CLOUD_STYLE,
  clouds3dLayers: [],
};

/** Every key Clouds3dSettings owns, in declaration order (presets, sharing). */
export const CLOUDS_3D_SETTING_KEYS = Object.keys(CLOUDS_3D_DEFAULTS) as (keyof Clouds3dSettings)[];

/** The four built-in puff layers, in panel order. */
export type BuiltInCloudLayer = "bottom" | "mid" | "sky" | "extend";
export const BUILT_IN_CLOUD_LAYERS: BuiltInCloudLayer[] = ["sky", "extend", "mid", "bottom"];
export const CLOUD_LAYER_ON_KEY = {
  bottom: "bottomClouds3d",
  mid: "midClouds3d",
  sky: "skyClouds3d",
  extend: "extendClouds3d",
} as const satisfies Record<BuiltInCloudLayer, keyof Clouds3dSettings>;
export const CLOUD_LAYER_STYLE_KEY = {
  bottom: "bottomClouds3dStyle",
  mid: "midClouds3dStyle",
  sky: "skyClouds3dStyle",
  extend: "extendClouds3dStyle",
} as const satisfies Record<BuiltInCloudLayer, keyof Clouds3dSettings>;
