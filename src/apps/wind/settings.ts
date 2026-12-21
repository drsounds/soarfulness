// Wind settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

import type { WindSource } from "./wind";
import type { AppSoundEntry } from "@/lib/appCatalog";

export type WindSettings = {
  // VIND (apps/wind/wind.ts): any number of winds, each with its own direction,
  // speed and gusts, added from the VIND button in the main view. They can
  // steer the wave direction, add to the sway and push a surface current
  // (each optional), and drive the wind sound. windAltitudeAudioOn
  // (HÖJDLJUD, on by default) fades the water sound into surface noise and
  // then wind as the camera rises above the water.
  winds: WindSource[];
  windWavesOn: boolean;
  windWaveStrength: number;
  windSwayOn: boolean;
  windSwayStrength: number;
  windCurrentOn: boolean;
  windCurrentStrength: number;
  windSoundOn: boolean;
  windSoundVolume: number;
  windAltitudeAudioOn: boolean;
  /**
   * VIND UNDER YTAN: keep the wind sound going (muffled) at and under the
   * water surface instead of fading it out each time a wave washes over the
   * camera. windUnderwaterLevel (0..1) is how much of it stays fully under.
   */
  windUnderwaterOn: boolean;
  windUnderwaterLevel: number;
  /** VINDLJUD TEMPO (0.25..3) and TONHÖJD (0.5..2), 1 = natural. */
  windSoundSpeed: number;
  windSoundPitch: number;
  /**
   * VATTENLJUD ALLTID: keep the water sound at full level at any height
   * instead of HÖJDLJUD fading it out as the camera rises.
   */
  windKeepWaterSound: boolean;
  /**
   * Which sound plays for VINDLJUD: "" is the built-in WebAudio wind that
   * follows the wind's live speed and direction; any other value is a
   * recorded track's id from an installed app's manifest.json "sounds" list
   * (AppSoundEntry). Persisted as a plain string so a save keeps working
   * when the track comes and goes later; an unknown id or "" plays the
   * stock recording (resolveWindTrack).
   */
  windSoundSource: string;
};

/**
 * windSoundSource "" = the stock recording (WIND_DEFAULT_TRACK). It used to
 * mean the synthesized wind, which is gone: saves holding "" now get the
 * stock recorded wind.
 */
export const WIND_SYNTH_SOURCE = "";

/** The stock recorded wind in public/apps/wind ("the-wind"). */
export const WIND_DEFAULT_TRACK = "wind2";

export const WIND_DEFAULTS: WindSettings = {
  // VIND (apps/wind/wind.ts): no winds until one is added from the VIND button;
  // its effects and sound are on so a new wind works right away. HÖJDLJUD
  // is on by default.
  winds: [],
  windWavesOn: true,
  windWaveStrength: 1,
  windSwayOn: true,
  windSwayStrength: 1,
  windCurrentOn: true,
  windCurrentStrength: 1,
  windSoundOn: true,
  windSoundVolume: 0.6,
  windAltitudeAudioOn: true,
  // On by default: the wind fading in and out with every swell sounded
  // mechanical.
  windUnderwaterOn: true,
  windUnderwaterLevel: 0.4,
  windSoundSpeed: 1,
  windSoundPitch: 1,
  windKeepWaterSound: false,
  // Use the first wind sound an installed app ships ("" = synthesized).
  windSoundSource: "",
};

/** Every key WindSettings owns, in declaration order (presets, sharing). */
export const WIND_SETTING_KEYS = Object.keys(WIND_DEFAULTS) as (keyof WindSettings)[];

/** The settings of a switched-off app: no winds, nothing steered or swayed. */
export function windOff(s: Readonly<WindSettings>): WindSettings {
  return {
    ...s,
    winds: [],
    windWavesOn: false,
    windSwayOn: false,
    windCurrentOn: false,
    windSoundOn: false,
    windAltitudeAudioOn: false,
  };
}

/** The recorded wind sounds an installed app offers, in manifest order. */
export function windSoundOptions(sounds: readonly AppSoundEntry[]): AppSoundEntry[] {
  return sounds.filter((s) => s.type === "wind");
}

/**
 * The recorded wind to play for a windSoundSource id: that track, else the
 * stock one (WIND_DEFAULT_TRACK), else the first offered. Undefined only when
 * no app offers a wind sound at all.
 */
export function resolveWindTrack(
  sounds: readonly AppSoundEntry[],
  id: string,
): AppSoundEntry | undefined {
  const tracks = windSoundOptions(sounds);
  return (
    tracks.find((s) => s.id === id) ?? tracks.find((s) => s.id === WIND_DEFAULT_TRACK) ?? tracks[0]
  );
}
