import type * as THREE from "three";

// The app ("plugin") contract. Every feature that can be switched on, tuned
// or left out lives in its own folder under src/apps/<id>/ with:
//
//   manifest.json  who the app is and what it depends on (AppManifest)
//   settings.ts    its slice of the persisted settings + defaults
//   app.ts         defineApp({ manifest, settings, createRuntime? })
//   *.ts / *.tsx   one class / component / hook per file
//
// The registry (registry.ts) validates every manifest, resolves the
// dependency graph and hands the apps out in load order. See
// docs/architecture/apps.md for the full guide.

/** What kind of feature an app is; used for grouping in docs and tooling. */
export type AppKind =
  /** Draws something in the 3D scene (snow, aurora, fireworks, ...). */
  | "scene-fx"
  /** Full-screen post-processing or screen overlays (retro, fog overlay). */
  | "screen-fx"
  /** Moves the camera / bather (drift, wind current). */
  | "motion"
  /** Lighting, sky and time of day. */
  | "environment"
  /** Things the bather wears or holds (hood). */
  | "bather"
  /** User content placed in the world (decorations). */
  | "content"
  /** A way of moving through the world (swimmer, swing, fly, ...). */
  | "camera-mode"
  /** A switchable part of another feature (tornado, ride). */
  | "feature";

export type AppManifest = {
  /** kebab-case, equal to the folder name under src/apps/. */
  id: string;
  /** The in-app (Swedish) label, e.g. "NORRSKEN". */
  name: string;
  /** Plain English title for docs and tooling. */
  title: string;
  /** Semantic version of the app's own contract (settings keys, exports). */
  version: string;
  description: string;
  kind: AppKind;
  /**
   * The archetype the app implements or inherits (core/apps/archetypes.json):
   * a concept such as "soaring" or "ornament", or an aspect such as
   * "weather" or "nostalgia". Declaration only for now.
   */
  archetype?: string;
  /** Settings sub view the app's dials live in (SETTINGS_GROUPS id). */
  settingsGroup?: string;
  /** Other apps this one needs, id → semver range ("^1.0.0", "1.x", "*"). */
  dependencies?: Record<string, string>;
  /** Apps it works with when present but doesn't need. */
  optionalDependencies?: Record<string, string>;
  /**
   * Where the app's runtime sits in the host's start and frame order (lower
   * first, default 0). Dependencies always come first; among the rest, ties
   * keep the registry's order. Scene objects are added in this order, so it
   * also settles which of two overlapping transparent effects draws on top.
   */
  order?: number;
  /**
   * Only on the web site: native builds leave the app out
   * (scripts/vite-plugin-web-only-apps.ts) and the native app keeps it off.
   */
  webOnly?: boolean;
  /** Top-level key of the app's texts in src/locales/*.json. */
  i18nNamespace?: string;
  /** Prefix of the app's settings keys. */
  settingsPrefix?: string;
  /**
   * File names in the app's folder that native builds leave out while the
   * rest of the app ships (src/native-stubs/<id>/ stands in for them).
   */
  webOnlyFiles?: string[];
  /** Keys inside i18nNamespace that native builds drop. */
  webOnlyI18nKeys?: string[];
  /** Settings keys whose VOICE entries native builds drop. */
  webOnlySettings?: string[];
  /**
   * False for apps the user can't switch off from APPS because other core
   * code depends on them (default true).
   */
  switchable?: boolean;
  /**
   * A built-in ("virtual") app: its code stays in the core (routes/index.tsx
   * and friends) and the app only declares it: id, settings, dependencies and
   * the startup/shutdown events the core listens to (core/apps/lifecycle.ts)
   * to show or hide its buttons and settings.
   */
  builtIn?: boolean;
  /** Off-by-default apps say so; the defaults in settings.ts are the truth. */
  defaultEnabled?: boolean;
};

/** An app's slice of the persisted settings snapshot (`Persisted`). */
export type AppSettingsSlice<S extends object> = {
  defaults: Readonly<S>;
  keys: readonly (keyof S)[];
};

/** Handed to createRuntime once, when the 3D scene is built. */
export type SceneAppContext = {
  scene: THREE.Scene;
};

/** The scene's light right now, as the ocean shader sees it. */
export type FrameLight = {
  skyColor: THREE.Color;
  horizonColor: THREE.Color;
  /** Deep-water color. */
  waterColor: THREE.Color;
  waterShallowColor: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
};

/**
 * Handed to AppRuntime.frame every rendered frame: the host's view of the
 * world this frame. Read-only for apps. Add a field here (and fill it in
 * routes/index.tsx) when an app needs something more from the host.
 */
export type FrameContext = {
  /** Seconds since the page loaded (animation clock). */
  time: number;
  /** Seconds since the last frame. */
  dt: number;
  camera: THREE.PerspectiveCamera;
  /** 0 (day) .. 1 (night), DYGNSBYTE's curve (apps/day-night). */
  night: number;
  /** 0 (above) .. 1 (under water), eased. */
  underwater: number;
  /** World Y of the water plane. */
  waterLevel: number;
  /** True while the camera is inside a scene's "-indoors" boundary. */
  insideIndoors: boolean;
  /** Camera height above the wave surface right under it (m, negative below). */
  eyeAboveWater: number;
  /** The loaded .glb scene and its id, if any. */
  model: THREE.Object3D | null;
  sceneId: string | null;
  /** Additional imported content roots that scene effects may follow. */
  extraRoots: THREE.Object3D[];
  /** True while the player is placing decorations (DEKORATIONER's gizmo is live). */
  placingContent?: boolean;
  /**
   * The whirlpool (VIRVEL/TORNADO): whether it is on in the current mode,
   * its center in world xz and its radius (m).
   */
  whirlpool?: { active: boolean; x: number; z: number; radius: number };
  /** LOW GRAPHICS MODE: apps should halve particle counts and skip extras. */
  lowEnd: boolean;
  /** Renderer pixel ratio and drawing-buffer height (px). */
  pixelRatio: number;
  pixelHeight: number;
  /** Viewport height in CSS px. */
  viewportHeight: number;
  /** The master sound switch (LJUD); apps with sound must respect it. */
  audioOn: boolean;
  light: FrameLight;
};

/** The live part of an app inside the render loop. */
//
// frame() covers apps that only draw. Apps that feed the host's physics or
// run at a specific point of the frame expose their own extra methods
// (WindRuntime.current(), OpenDriftRuntime.step(), SnowRuntime.updateCover())
// that the host calls where they belong.
//
// Lifecycle. The host creates every runtime when the scene is built, then
// calls startup() on the runtimes of the enabled apps and shutdown() on the
// disabled ones, so every runtime starts in a known state. After that,
// turning an app on (AppFlags.setEnabled) calls its startup() and turning it
// off calls its shutdown(); a disabled app's frame() is not called at all.
// startup() makes the app's objects visible and starts what it needs to run
// (sound, timers); shutdown() hides them again and stops them, leaving
// nothing running or drawn. Both must be safe to call repeatedly in either
// order. dispose() is the final teardown (scene rebuild), not part of the
// on/off cycle.
export interface AppRuntime<S extends object = object> {
  startup?(): void;
  shutdown?(): void;
  frame?(frame: FrameContext, settings: Readonly<S>): void;
  dispose(): void;
}

export type AppDefinition<S extends object = object, R extends AppRuntime<S> = AppRuntime<S>> = {
  manifest: AppManifest;
  settings?: AppSettingsSlice<S>;
  /** Not every runtime needs the scene (wind, drift, fog overlay). */
  createRuntime?: (ctx: SceneAppContext) => R;
};

/** Identity helper that keeps the settings/runtime types of an app. */
export function defineApp<S extends object, R extends AppRuntime<S> = AppRuntime<S>>(
  def: AppDefinition<S, R>,
): AppDefinition<S, R> {
  return def;
}

/** Any app, whatever its settings and runtime types (registry storage). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAppDefinition = AppDefinition<any, any>;
