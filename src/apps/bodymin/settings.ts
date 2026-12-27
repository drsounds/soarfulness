// BODYMIN settings: this app's slice of the persisted settings snapshot (lib/settingsShared.ts).

/**
 * What plays while the Roaming app watches: the body in its camera, the steps and movements it
 * notices (also with the phone in a pocket), or the body when it is seen and movements otherwise.
 */
export const BODYMIN_INPUTS = ["auto", "body", "movement"] as const;
export type BodyminInput = (typeof BODYMIN_INPUTS)[number];

/** What a step does: a note of its own, the next chord (while chords play), or nothing. */
export const BODYMIN_STEPS = ["note", "chord", "off"] as const;
export type BodyminSteps = (typeof BODYMIN_STEPS)[number];

export type BodyminSettings = {
  /** The whole body plays the theremin instead of the hands. */
  bodyminOn: boolean;
  bodyminInput: BodyminInput;
  /** How small a movement is heard, 0..1. */
  bodyminSensitivity: number;
  /** How loud a still body is, 0..1. */
  bodyminStill: number;
  bodyminSteps: BodyminSteps;
  bodyminStepLevel: number;
  /** Turning away from the camera softens the sound. */
  bodyminTurn: boolean;
  /** Sitting and lying down play an octave lower. */
  bodyminPosture: boolean;
  /** Draw the tracked body as light. */
  bodyminFigure: boolean;
};

export const BODYMIN_DEFAULTS: BodyminSettings = {
  bodyminOn: false,
  bodyminInput: "auto",
  bodyminSensitivity: 0.5,
  bodyminStill: 0.2,
  bodyminSteps: "note",
  bodyminStepLevel: 0.6,
  bodyminTurn: true,
  bodyminPosture: true,
  bodyminFigure: true,
};

/** Every key BodyminSettings owns, in declaration order. */
export const BODYMIN_SETTING_KEYS = Object.keys(BODYMIN_DEFAULTS) as (keyof BodyminSettings)[];
