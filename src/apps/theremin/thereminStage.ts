import type { Group } from "three";
import type { SoundRig } from "./SoundRig";
import type {
  BodyLead,
  CameraView,
  Hand,
  Harmony,
  InstrumentPose,
  NoteSet,
  PictureBox,
  RoamingView,
} from "./types";

/**
 * What the theremin is playing right now, for apps that build on it (apps/synth, apps/chords,
 * apps/bodymin). Written by ThereminRuntime every frame; those apps run after it, so they always see this frame.
 */
export const thereminStage: {
  /** Null while the theremin is off (or has no sound to give). */
  rig: SoundRig | null;
  /** Pitch, glide included, and loudness 0..1. */
  hz: number;
  gain: number;
  /** How much the pitch hand would sound, 0..1, also when the theremin's own voice is silent. */
  reach: number;
  /** The note (MIDI) the pitch hand is at, before it is pulled to a scale. */
  handNote: number;
  hands: readonly Hand[];
  pose: InstrumentPose;
  /** The notes the pitch is pulled to, the chord's while chords play. */
  notes: NoteSet;
  /** The camera picture; null while there is none. */
  view: CameraView | null;
  /** What the Roaming app sees; null while the camera in here is used instead. */
  roaming: RoamingView | null;
  /** Drawn with the hands, in metres in front of the camera. */
  overlay: Group | null;
  /** Set by the chords while they are on; the theremin reads it on its next frame. */
  harmony: Harmony | null;
  /** Set while a whole body plays instead of the hands; read on the next frame too. */
  body: BodyLead | null;
  /** Where that body is in the picture. */
  bodyBox: PictureBox | null;
} = {
  rig: null,
  hz: 220,
  gain: 0,
  reach: 0,
  handNote: 60,
  hands: [],
  pose: { x: 0, y: 0, z: -0.5, scale: 1, flipped: false },
  notes: { root: 0, steps: [0] },
  view: null,
  roaming: null,
  overlay: null,
  harmony: null,
  body: null,
  bodyBox: null,
};
