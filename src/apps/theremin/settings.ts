import { SCALES, type ScaleId } from "./music";
import { roamingAvailable } from "./RoamingFeed";

// Theremin settings: this app's slice of the persisted settings snapshot (lib/settingsShared.ts
// `Persisted` is the intersection of every app's slice). The defaults are spread into DEFAULTS in
// routes/index.tsx.

/**
 * Who watches the hands: the Roaming app (Android only), or the camera and models in here. The
 * latter is the legacy mode: it works everywhere, but is slow on phones.
 */
export const THEREMIN_SOURCES = ["roaming", "camera"] as const;
export type ThereminSource = (typeof THEREMIN_SOURCES)[number];

/** For the legacy mode. "user" is the selfie camera, "environment" the one on the back, "off" plays by touch only. */
export const THEREMIN_CAMERAS = ["user", "environment", "off"] as const;
export type ThereminCamera = (typeof THEREMIN_CAMERAS)[number];

export const THEREMIN_WAVES = ["theremin", "sine", "triangle", "sawtooth", "square"] as const;
export type ThereminWave = (typeof THEREMIN_WAVES)[number];

export const THEREMIN_SCALES = Object.keys(SCALES) as ScaleId[];

/** Volume when only the pitch hand is seen. */
export const THEREMIN_LONE_HANDS = ["full", "hold", "silent"] as const;
export type ThereminLoneHand = (typeof THEREMIN_LONE_HANDS)[number];

export type ThereminTuning = {
  /** Lowest and highest note of the pitch field, MIDI numbers. */
  thereminLow: number;
  thereminHigh: number;
  thereminScale: ScaleId;
  /** 0 = C .. 11 = B */
  thereminRoot: number;
  /** How hard notes are pulled to the scale, 0..1. */
  thereminCorrection: number;
};

export type ThereminSettings = ThereminTuning & {
  // THEREMIN: play a theremin with your hands in front of the camera, over the water.
  thereminOn: boolean;
  thereminSource: ThereminSource;
  thereminCamera: ThereminCamera;
  /** How much of the camera picture shows over the water, 0 (hands only) .. 1. */
  thereminVideoOpacity: number;
  /** Cut the room away and keep only the person. */
  thereminBgRemoval: boolean;
  /** Width of the soft edge around the person, 0..1. */
  thereminBgSoftness: number;
  /** Draw the tracked hands as light. */
  thereminHandsOn: boolean;
  /** 0 hides the instrument (it still plays). */
  thereminInstrumentOpacity: number;
  /** Marks where the notes are, in front of the pitch antenna. */
  thereminGuideOn: boolean;
  /** 1 = as wide as fits the view. */
  thereminSize: number;
  /** Placement in the view, -1..1 of half the view from the middle. */
  thereminX: number;
  thereminY: number;
  /** Pitch antenna on the left. */
  thereminLeftHanded: boolean;
  thereminVolume: number;
  thereminWave: ThereminWave;
  thereminBrightness: number;
  thereminVibrato: number;
  thereminReverb: number;
  /** Glide between notes, ms. */
  thereminGlide: number;
  /** How far the pitch field reaches from the antenna, cm (at full size). */
  thereminReach: number;
  thereminLoneHand: ThereminLoneHand;
  /** Only sound while thumb and index finger of the pitch hand touch. */
  thereminPinch: boolean;
  /** Fingers or mouse on the screen play instead of turning the view. */
  thereminTouch: boolean;
};

export const THEREMIN_DEFAULTS: ThereminSettings = {
  thereminOn: false,
  thereminSource: "roaming",
  thereminCamera: "user",
  thereminVideoOpacity: 0.5,
  thereminBgRemoval: true,
  thereminBgSoftness: 0.4,
  thereminHandsOn: true,
  thereminInstrumentOpacity: 0.6,
  thereminGuideOn: true,
  thereminSize: 1,
  thereminX: 0,
  thereminY: -0.55,
  thereminLeftHanded: false,
  thereminVolume: 0.6,
  thereminWave: "theremin",
  thereminBrightness: 0.5,
  thereminVibrato: 0.15,
  thereminReverb: 0.45,
  thereminGlide: 90,
  // A calm start: three octaves of A minor pentatonic, gently pulled to the notes.
  thereminLow: 45,
  thereminHigh: 81,
  thereminScale: "pentatonicMinor",
  thereminRoot: 9,
  thereminCorrection: 0.6,
  thereminReach: 30,
  thereminLoneHand: "full",
  thereminPinch: false,
  thereminTouch: false,
};

/** Every key ThereminSettings owns, in declaration order. */
export const THEREMIN_SETTING_KEYS = Object.keys(THEREMIN_DEFAULTS) as (keyof ThereminSettings)[];

/** Who watches the hands on this device: without Roaming's plugin, always the camera in here. */
export const sourceOf = (s: Pick<ThereminSettings, "thereminSource">): ThereminSource =>
  s.thereminSource === "roaming" && roamingAvailable() ? "roaming" : "camera";

/** Whether nothing watches, so there is only touch. */
export const touchOnly = (s: Pick<ThereminSettings, "thereminSource" | "thereminCamera">) =>
  sourceOf(s) === "camera" && s.thereminCamera === "off";

/** Whether fingers on the screen play: always when there is nothing else to play with. */
export const playsByTouch = (
  s: Pick<ThereminSettings, "thereminOn" | "thereminTouch" | "thereminSource" | "thereminCamera">,
) => s.thereminOn && (s.thereminTouch || touchOnly(s));
