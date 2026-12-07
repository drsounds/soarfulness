// Streamify settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

export type StreamifySettings = {
  // STRÖMMAR: scene objects named "...stream..." carry the bather along their
  // local X axis, and objects named "...whirlpool..." open a whirlpool that
  // pulls harder the closer you get (apps/streamify/StreamField.ts).
  streamifyOn: boolean;
  // Speed (m/s) of a stream at full strength (inside it).
  streamifySpeed: number;
  // How hard a whirlpool pulls (1 = 100 %): the inward and swirling push.
  streamifyWhirlpoolPull: number;
  // How far out a whirlpool reaches, as a multiple of its own radius.
  streamifyWhirlpoolReach: number;
  // How far (m) a stream still acts beyond its own bounds, fading with
  // distance. Streams in reach of each other blend into a path.
  streamifyReach: number;
  // Turn the waves to run the way the nearby stream flows.
  streamifyWaveFollow: boolean;
  // Turn the view to look along the current while carried by a stream.
  streamifyFaceFlow: boolean;
  // Keep the marker objects visible (for scene authors); hidden by default.
  streamifyShowMarkers: boolean;
};

export const STREAMIFY_DEFAULTS: StreamifySettings = {
  streamifyOn: true,
  streamifySpeed: 4,
  streamifyWhirlpoolPull: 1,
  streamifyWhirlpoolReach: 3,
  streamifyReach: 40,
  streamifyWaveFollow: true,
  streamifyFaceFlow: false,
  streamifyShowMarkers: false,
};

/** Every key StreamifySettings owns, in declaration order (presets, sharing). */
export const STREAMIFY_SETTING_KEYS = Object.keys(
  STREAMIFY_DEFAULTS,
) as (keyof StreamifySettings)[];
