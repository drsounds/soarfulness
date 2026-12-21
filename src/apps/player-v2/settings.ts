// SPELARE V2 settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted`). Off by default: with
// playerV2On false the bather is the plain camera, exactly as before.

/** The pattern printed on the bathing suit (drawn on a canvas texture). */
export type PlayerV2SuitPattern = "plain" | "stripes" | "dots" | "checks" | "waves" | "scales";

export const PLAYER_V2_SUIT_PATTERNS: readonly PlayerV2SuitPattern[] = [
  "plain",
  "stripes",
  "dots",
  "checks",
  "waves",
  "scales",
];

export type PlayerV2Settings = {
  /** The v2 player: astral body + suit + gear around the camera. */
  playerV2On: boolean;
  /** Body height in metres (eye level is 93 % of it). */
  playerV2Height: number;
  /** "#rrggbb" glow of the astral body. */
  playerV2BodyColor: string;
  /** 0..1 how see-through the astral body is (0 = invisible). */
  playerV2BodyOpacity: number;
  /** 0..3 rim glow strength. */
  playerV2Glow: number;
  /** "#rrggbb" bathing suit base color. */
  playerV2SuitColor: string;
  playerV2SuitPattern: PlayerV2SuitPattern;
  /** "#rrggbb" color of the printed pattern. */
  playerV2SuitPatternColor: string;
  /** Pattern repeats across the suit (1 = default size). */
  playerV2SuitPatternScale: number;
  /** FLYTBÄLTE: the float belt carries the body in the waves. Off = sink and swim. */
  playerV2BeltOn: boolean;
  /** "#rrggbb" belt foam color. */
  playerV2BeltColor: string;
  /** Metres the belt rides under the water surface (deeper = head lower). */
  playerV2BeltDepth: number;
  /** SELE: harness on the suit's shoulder straps while swinging. */
  playerV2HarnessOn: boolean;
  /** "#rrggbb" harness webbing color. */
  playerV2HarnessColor: string;
  /** AQUAJOGGING I GUNGAN: the body aqua jogs while swinging instead of hanging still. */
  playerV2SwingJogOn: boolean;
  /** Jog stride rate in the swing (1 = 1.1 strides per second, 0 = still). */
  playerV2SwingJogSpeed: number;
  /** Jog stride size in the swing (1 = normal, 0 = still stance, 2.5 = high knees). */
  playerV2SwingJogIntensity: number;
  /** 0..1 how much the jog slows at the bottom of the swing's arc (1 = stops). */
  playerV2SwingJogSlowBottom: number;
  /** 0..1 how much the jog slows at the top of the swing's arc (1 = stops). */
  playerV2SwingJogSlowTop: number;
  /**
   * NATURLIG FLYTKRAFT with the belt off: the body's buoyancy when fully
   * under water, relative to its weight (+0.03 floats with the face just
   * out, 0 hovers, negative sinks slowly).
   */
  playerV2Buoyancy: number;
  /** Vertical swim speed under water, m/s (NAV forward while looking up/down). */
  playerV2SwimSpeed: number;
  /** Water drag multiplier (higher = slower sinking/rising). */
  playerV2WaterDrag: number;
  /** View from behind the body, metres (0 = first person, camera in the head). */
  playerV2ViewDistance: number;
};

export const PLAYER_V2_DEFAULTS: PlayerV2Settings = {
  playerV2On: false,
  playerV2Height: 1.75,
  playerV2BodyColor: "#8fe9ff",
  playerV2BodyOpacity: 0.45,
  playerV2Glow: 1.2,
  playerV2SuitColor: "#1d4fd8",
  playerV2SuitPattern: "plain",
  playerV2SuitPatternColor: "#ffffff",
  playerV2SuitPatternScale: 1,
  playerV2BeltOn: true,
  playerV2BeltColor: "#ffc21a",
  playerV2BeltDepth: 0.35,
  playerV2HarnessOn: true,
  playerV2HarnessColor: "#26262b",
  playerV2SwingJogOn: true,
  playerV2SwingJogSpeed: 1,
  playerV2SwingJogIntensity: 1,
  playerV2SwingJogSlowBottom: 0.5,
  playerV2SwingJogSlowTop: 0.5,
  playerV2Buoyancy: -0.02,
  playerV2SwimSpeed: 1.2,
  playerV2WaterDrag: 1,
  playerV2ViewDistance: 0,
};

/** Every key PlayerV2Settings owns, in declaration order (presets, sharing). */
export const PLAYER_V2_SETTING_KEYS = Object.keys(PLAYER_V2_DEFAULTS) as (keyof PlayerV2Settings)[];

export function sanitizePlayerV2SuitPattern(v: unknown): PlayerV2SuitPattern {
  return PLAYER_V2_SUIT_PATTERNS.includes(v as PlayerV2SuitPattern)
    ? (v as PlayerV2SuitPattern)
    : "plain";
}

/** Per-key normalizers for useAppSettings (stored values can be anything). */
export const PLAYER_V2_NORMALIZERS: {
  [K in keyof PlayerV2Settings]?: (v: PlayerV2Settings[K]) => PlayerV2Settings[K];
} = {
  playerV2SuitPattern: sanitizePlayerV2SuitPattern,
};
