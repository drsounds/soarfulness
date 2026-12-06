// Streamify settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

export type StreamifySettings = {
  // STRÖMMAR: scene objects named "...stream..." carry the bather along their
  // local X axis, and objects named "...whirlpool..." open a whirlpool that
  // pulls harder the closer you get (apps/streamify/StreamField.ts).
  streamifyOn: boolean;
  // Speed (m/s) of a stream at its centre, before the edge fades it out.
  streamifySpeed: number;
  // How hard a whirlpool pulls (1 = 100 %): the inward and swirling push.
  streamifyWhirlpoolPull: number;
  // How far out a whirlpool reaches, as a multiple of its own radius.
  streamifyWhirlpoolReach: number;
  // Keep the marker objects visible (for scene authors); hidden by default.
  streamifyShowMarkers: boolean;
};

export const STREAMIFY_DEFAULTS: StreamifySettings = {
  streamifyOn: true,
  streamifySpeed: 4,
  streamifyWhirlpoolPull: 1,
  streamifyWhirlpoolReach: 3,
  streamifyShowMarkers: false,
};

/** Every key StreamifySettings owns, in declaration order (presets, sharing). */
export const STREAMIFY_SETTING_KEYS = Object.keys(
  STREAMIFY_DEFAULTS,
) as (keyof StreamifySettings)[];
