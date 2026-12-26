// Synthesizer settings: this app's slice of the persisted settings snapshot. Shares are 0..1.
// Volume, waveform, brightness and the amounts of vibrato and reverb are the theremin's own
// (apps/theremin/settings.ts).

export const NOISE_COLORS = ["white", "pink", "brown"] as const;
export type NoiseColor = (typeof NOISE_COLORS)[number];

export const IMPULSE_SOURCES = ["noise", "sample"] as const;
export type ImpulseSource = (typeof IMPULSE_SOURCES)[number];

/** What a gesture can steer. */
export const GESTURE_TARGETS = [
  "none",
  "brightness",
  "vibrato",
  "grainPosition",
  "grainSize",
  "grainLevel",
  "impulse",
  "reverb",
] as const;
export type GestureTarget = (typeof GESTURE_TARGETS)[number];

export type ToneSettings = {
  synthToneLevel: number;
  synthResonance: number;
  synthDrive: number;
  /** Between the two oscillators, cents. */
  synthDetune: number;
  synthSub: number;
  /** Hz */
  synthVibratoRate: number;
};

export type GrainSettings = {
  synthGrainLevel: number;
  /** Sample id: built in, or one from the user's library. */
  synthGrainSample: string;
  /** Length of a grain, ms. */
  synthGrainSize: number;
  /** Grains per second. */
  synthGrainDensity: number;
  /** Where in the sample grains are taken. */
  synthGrainPosition: number;
  /** Travel through the sample by itself, samples per second (negative = backwards). */
  synthGrainDrift: number;
  /** Random spread of the position. */
  synthGrainSpray: number;
  /** Random detune, cents. */
  synthGrainScatter: number;
  /** Stereo width. */
  synthGrainSpread: number;
  /** Share of grains played backwards. */
  synthGrainReverse: number;
  /** Follow the pitch being played (off = the sample's own pitch). */
  synthGrainFollow: boolean;
};

export type EqualizerSettings = {
  /** Removes everything below, Hz (20 = off). */
  synthEqLowCut: number;
  /** Gain of each band, dB. */
  synthEqLow: number;
  synthEqLowMid: number;
  synthEqMid: number;
  synthEqHighMid: number;
  synthEqHigh: number;
};

export type ImpulseSettings = {
  /** 0 takes the effect out of the chain. */
  synthIrMix: number;
  /** "noise" builds the impulse from noise, "sample" uses one from the library. */
  synthIrSource: ImpulseSource;
  synthIrSample: string;
  synthIrNoise: NoiseColor;
  /** Seconds (a sample is cut to this). */
  synthIrLength: number;
  /** How fast it dies away: 0 = not at all, 1 = a short burst. */
  synthIrDecay: number;
  /** How much duller the tail gets. */
  synthIrDamping: number;
  /** ms */
  synthIrPreDelay: number;
  synthIrReverse: boolean;
};

export type RoomSettings = {
  /** Time to fall silent (-60 dB), seconds. */
  synthRoomTime: number;
  synthRoomSize: number;
  synthRoomDamping: number;
  /** ms */
  synthRoomPreDelay: number;
};

export type GestureSettings = {
  /** What closing thumb and index finger of each hand steers. */
  synthPinchPitch: GestureTarget;
  synthPinchVolume: GestureTarget;
  /** What tilting the pitch hand sideways steers. */
  synthTiltPitch: GestureTarget;
  /** How far gestures push. */
  synthGestureAmount: number;
};

export type KeySettings = {
  /** Piano keys on the screen and on the computer keyboard. */
  synthKeysOn: boolean;
  synthKeysLevel: number;
  /** Lowest C of the keys, MIDI number. */
  synthKeysBase: number;
  /** ms */
  synthKeysAttack: number;
  synthKeysRelease: number;
};

export type SynthSettings = ToneSettings &
  GrainSettings &
  EqualizerSettings &
  ImpulseSettings &
  RoomSettings &
  GestureSettings &
  KeySettings;

export const EQUALIZER_FLAT: EqualizerSettings = {
  synthEqLowCut: 20,
  synthEqLow: 0,
  synthEqLowMid: 0,
  synthEqMid: 0,
  synthEqHighMid: 0,
  synthEqHigh: 0,
};

export const SYNTH_DEFAULTS: SynthSettings = {
  // Tone and room start as the theremin sounds without this app; the grains come on top.
  synthToneLevel: 0.8,
  synthResonance: 0,
  synthDrive: 0,
  synthDetune: 5,
  synthSub: 0.12,
  synthVibratoRate: 5,
  synthGrainLevel: 0.45,
  synthGrainSample: "builtin:choir",
  synthGrainSize: 120,
  synthGrainDensity: 24,
  synthGrainPosition: 0.25,
  synthGrainDrift: 0.04,
  synthGrainSpray: 0.08,
  synthGrainScatter: 8,
  synthGrainSpread: 0.6,
  synthGrainReverse: 0,
  synthGrainFollow: true,
  ...EQUALIZER_FLAT,
  synthIrMix: 0,
  synthIrSource: "noise",
  synthIrSample: "builtin:choir",
  synthIrNoise: "pink",
  synthIrLength: 1.8,
  synthIrDecay: 0.55,
  synthIrDamping: 0.45,
  synthIrPreDelay: 12,
  synthIrReverse: false,
  synthRoomTime: 4.5,
  synthRoomSize: 0.9,
  synthRoomDamping: 0.35,
  synthRoomPreDelay: 25,
  synthPinchPitch: "none",
  synthPinchVolume: "brightness",
  synthTiltPitch: "none",
  synthGestureAmount: 1,
  synthKeysOn: false,
  synthKeysLevel: 0.6,
  synthKeysBase: 60,
  synthKeysAttack: 15,
  synthKeysRelease: 350,
};

/** Every key SynthSettings owns, in declaration order. */
export const SYNTH_SETTING_KEYS = Object.keys(SYNTH_DEFAULTS) as (keyof SynthSettings)[];

export const EQ_BANDS = [
  { key: "synthEqLow", hz: 100, type: "lowshelf" },
  { key: "synthEqLowMid", hz: 350, type: "peaking" },
  { key: "synthEqMid", hz: 1000, type: "peaking" },
  { key: "synthEqHighMid", hz: 3500, type: "peaking" },
  { key: "synthEqHigh", hz: 9000, type: "highshelf" },
] as const;

/** Lowest and highest first key. */
export const KEYS_BASE_RANGE = [24, 96] as const;
