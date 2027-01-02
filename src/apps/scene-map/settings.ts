// KARTA settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

/** Height the player lands at after moving with the map. */
export const SCENE_MAP_HEIGHTS = ["keep", "top"] as const;
export type SceneMapHeight = (typeof SCENE_MAP_HEIGHTS)[number];

export type SceneMapSettings = {
  // Shows the map button in the top bar (off by default).
  sceneMapOn: boolean;
  // "keep": the player keeps their current height; "top": lands on top of
  // whatever the map shows at that spot (the water line where there is
  // nothing, or where the scene is under water).
  sceneMapHeight: SceneMapHeight;
  // On: a tap only places the target and MOVE HERE moves the player.
  // Off: a tap moves the player straight away.
  sceneMapConfirm: boolean;
};

export const SCENE_MAP_DEFAULTS: SceneMapSettings = {
  sceneMapOn: false,
  sceneMapHeight: "keep",
  sceneMapConfirm: true,
};

/** Every key SceneMapSettings owns, in declaration order (presets, sharing). */
export const SCENE_MAP_SETTING_KEYS = Object.keys(SCENE_MAP_DEFAULTS) as (keyof SceneMapSettings)[];
