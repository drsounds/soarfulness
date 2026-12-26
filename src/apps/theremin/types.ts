/** Which antenna a hand plays: pitch (the upright rod) or volume (the loop). */
export type HandRole = "pitch" | "volume";

export type Vec3 = { x: number; y: number; z: number };

/** Number of landmarks MediaPipe reports per hand. */
export const HAND_POINTS = 21;

/**
 * One hand, placed in the theremin's own space: 21 points (MediaPipe's hand landmark order) in
 * metres, camera at the origin looking down -z, x to the right as seen on screen (already mirrored
 * for the selfie camera).
 */
export type Hand = {
  role: HandRole;
  points: Vec3[];
  /** 0 (thumb and index finger apart) .. 1 (touching). */
  pinch: number;
  /** A finger or the mouse on the screen, not a hand the camera sees. */
  touch?: boolean;
};

/** Where the instrument stands, and how big it is (1 = 0.42 m wide). */
export type InstrumentPose = { x: number; y: number; z: number; scale: number; flipped: boolean };

/** Notes to pull the pitch to: steps in semitones above the root (0 = C). */
export type NoteSet = { root: number; steps: readonly number[] };

/** How another app (apps/chords) changes what the theremin plays. */
export type Harmony = {
  /** Null leaves the theremin's own scale alone. */
  notes: NoteSet | null;
  /** The note (MIDI) the hand is taken to be at, instead of where it is; null leaves it. */
  handNote: number | null;
  /** The note is moved this many notes of the scale up or down. */
  shift: number;
  /** The step the hand is level with, for the marks on the rod; null hides them. */
  height: number | null;
  leadSilent: boolean;
  /** The volume hand is busy with something else. */
  fullVolume: boolean;
};
