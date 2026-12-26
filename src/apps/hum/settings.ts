/** What the humming plays. */
export const HUM_ROLES = ["both", "chords", "melody"] as const;
export type HumRole = (typeof HUM_ROLES)[number];

/** What its notes are pulled to; "off" is the nearest key of the piano. */
export const HUM_SNAPS = ["chord", "scale", "off"] as const;
export type HumSnap = (typeof HUM_SNAPS)[number];

/** A second voice this many steps of the scale from the first one. */
export const HUM_INTERVALS = [0, 2, 4, 5, 7, -2, -5] as const;
export type HumInterval = (typeof HUM_INTERVALS)[number];

/** Whether a hummed phrase is moved to the key, or its notes pulled to the key where they are. */
export const HUM_KEYS = ["move", "stay"] as const;
export type HumKey = (typeof HUM_KEYS)[number];

export type HumSettings = {
  humOn: boolean;
  humRole: HumRole;
  humSnap: HumSnap;
  humInterval: HumInterval;
  /** Octaves up from the voice. */
  humOctave: number;
  /** 0..1 */
  humLevel: number;
  /** How soft a voice is still heard, 0..1. */
  humSensitivity: number;
  /** Without them the microphone leaves out what the speakers play. */
  humHeadphones: boolean;
  humKey: HumKey;
};

export const HUM_DEFAULTS: HumSettings = {
  humOn: false,
  humRole: "both",
  humSnap: "scale",
  humInterval: 0,
  humOctave: 1,
  humLevel: 0.8,
  humSensitivity: 0.5,
  humHeadphones: false,
  humKey: "move",
};
export const HUM_SETTING_KEYS = Object.keys(HUM_DEFAULTS) as (keyof HumSettings)[];
