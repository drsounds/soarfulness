// SCENPLACERING settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

import type { SceneTransformOverrides } from "./sceneTransform";

export type SceneTransformSettings = {
  // SCENPLACERING: scene id → position/rotation/scale that replace the
  // scene manifest's own (src/apps/scene-transform/sceneTransform.ts).
  sceneTransformOverrides: SceneTransformOverrides;
};

export const SCENE_TRANSFORM_DEFAULTS: SceneTransformSettings = {
  sceneTransformOverrides: {} as SceneTransformOverrides,
};

/** Every key SceneTransformSettings owns, in declaration order (presets, sharing). */
export const SCENE_TRANSFORM_SETTING_KEYS = Object.keys(
  SCENE_TRANSFORM_DEFAULTS,
) as (keyof SceneTransformSettings)[];
