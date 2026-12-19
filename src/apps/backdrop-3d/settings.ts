// 3D-BAKGRUND settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

export type Backdrop3dSettings = {
  /** 3D-BAKGRUND: off by default (optional). Needs an environment skybox. */
  backdrop3dOn: boolean;
  /** How far away (m) the objects stand from the scene center. */
  backdrop3dDistance: number;
  /**
   * 0 = the objects follow you like the skybox does, 1 = they stay put in
   * the world (full parallax). They never come closer than half their
   * distance either way.
   */
  backdrop3dParallax: number;
  /** Object depth as a share of its width (0 = flat cards). */
  backdrop3dDepth: number;
  /** How much nearer the tall objects stand than the low ones (0..1). */
  backdrop3dDepthVariation: number;
  /** Skyline height (degrees above the horizon) that counts as an object. */
  backdrop3dMinHeight: number;
  /** Width (degrees) of the soft fade at each object's left and right end. */
  backdrop3dEdgeFade: number;
  /** How strongly stretched side/roof textures fade into a soft tone (0..1). */
  backdrop3dSideFade: number;
  /** Draw each object's outline in a debug color. */
  backdrop3dDebug: boolean;
};

export const BACKDROP_3D_DEFAULTS: Backdrop3dSettings = {
  backdrop3dOn: false,
  backdrop3dDistance: 450,
  backdrop3dParallax: 0.6,
  backdrop3dDepth: 0.35,
  backdrop3dDepthVariation: 0.3,
  backdrop3dMinHeight: 0.8,
  backdrop3dEdgeFade: 3,
  backdrop3dSideFade: 1,
  backdrop3dDebug: false,
};

/** Every key Backdrop3dSettings owns, in declaration order (presets, sharing). */
export const BACKDROP_3D_SETTING_KEYS = Object.keys(
  BACKDROP_3D_DEFAULTS,
) as (keyof Backdrop3dSettings)[];
