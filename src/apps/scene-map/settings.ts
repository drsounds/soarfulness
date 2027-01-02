// KARTA settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

/** Height the player lands at after moving with the map. */
export const SCENE_MAP_HEIGHTS = ["keep", "top"] as const;
export type SceneMapHeight = (typeof SCENE_MAP_HEIGHTS)[number];

/** Where the map button sits on the main view. */
export const SCENE_MAP_BUTTON_SPOTS = ["topbar", "side"] as const;
export type SceneMapButtonSpot = (typeof SCENE_MAP_BUTTON_SPOTS)[number];

/** Mini map window sizes, and their side length in CSS px. */
export const SCENE_MAP_MINI_SIZES = ["small", "medium", "large"] as const;
export type SceneMapMiniSize = (typeof SCENE_MAP_MINI_SIZES)[number];
export const SCENE_MAP_MINI_PX: Record<SceneMapMiniSize, number> = {
  small: 104,
  medium: 144,
  large: 196,
};

/** Mini map window shapes. */
export const SCENE_MAP_MINI_SHAPES = ["round", "square"] as const;
export type SceneMapMiniShape = (typeof SCENE_MAP_MINI_SHAPES)[number];

/** Mini map range (metres from the player to the window's edge). */
export const SCENE_MAP_MINI_RANGE_MIN = 10;
export const SCENE_MAP_MINI_RANGE_MAX = 1000;

export type SceneMapSettings = {
  // Shows the map button on the main view (off by default).
  sceneMapOn: boolean;
  // "topbar": a round button in the top bar; "side": a labeled button in the
  // right-hand button column (with SCENERY, VIND...).
  sceneMapButtonSpot: SceneMapButtonSpot;
  // "keep": the player keeps their current height; "top": lands on top of
  // whatever the map shows at that spot (the water line where there is
  // nothing, or where the scene is under water).
  sceneMapHeight: SceneMapHeight;
  // On: a tap only places the target and MOVE HERE moves the player.
  // Off: a tap moves the player straight away.
  sceneMapConfirm: boolean;
  // MINI MAP: a small always-on map window on the main view, centered on
  // the player. Tapping it opens the full map.
  sceneMapMini: boolean;
  sceneMapMiniSize: SceneMapMiniSize;
  // Metres from the player to the window's edge.
  sceneMapMiniRange: number;
  // Off: north stays up and the arrow turns. On: the map turns so the way
  // the player looks is always up.
  sceneMapMiniHeadingUp: boolean;
  sceneMapMiniShape: SceneMapMiniShape;
};

export const SCENE_MAP_DEFAULTS: SceneMapSettings = {
  sceneMapOn: false,
  sceneMapButtonSpot: "topbar",
  sceneMapHeight: "keep",
  sceneMapConfirm: true,
  sceneMapMini: false,
  sceneMapMiniSize: "medium",
  sceneMapMiniRange: 60,
  sceneMapMiniHeadingUp: false,
  sceneMapMiniShape: "round",
};

/** Every key SceneMapSettings owns, in declaration order (presets, sharing). */
export const SCENE_MAP_SETTING_KEYS = Object.keys(SCENE_MAP_DEFAULTS) as (keyof SceneMapSettings)[];

/** A stored value of one of the lists above, or the fallback when it isn't one. */
export function pickOption<T extends string>(list: readonly T[], v: unknown, fallback: T): T {
  return (list as readonly unknown[]).includes(v) ? (v as T) : fallback;
}

/** The mini map range clamped to its slider range (NaN → default). */
export function miniRange(v: unknown): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : SCENE_MAP_DEFAULTS.sceneMapMiniRange;
  return Math.min(SCENE_MAP_MINI_RANGE_MAX, Math.max(SCENE_MAP_MINI_RANGE_MIN, n));
}
