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

/** What a whole body in the picture plays, in place of the hands (apps/bodymin). */
export type BodyLead = {
  /** 0 the lowest note .. 1 the highest. */
  height: number;
  /** 0..1 */
  volume: number;
  /** Semitones added to the note. */
  shift: number;
  /** 0 as bright as the dial says .. 1 dark. */
  muffled: number;
};

/** A part of the camera picture, 0..1 from its top left corner. It may reach outside. */
export type PictureBox = { x: number; y: number; width: number; height: number };

/** Size and angle of a camera picture. */
export type PictureFrame = {
  width: number;
  height: number;
  /** Shown like a mirror. */
  mirrored: boolean;
  /** Field of view along the picture's long side, degrees. */
  fov: number;
};

/** The camera picture, for apps that look at it too. */
export type CameraView = PictureFrame & { video: HTMLVideoElement };

/** How the connection to the Roaming app is (apps/theremin/RoamingFeed.ts). */
export type RoamingLink =
  | "off"
  | "connecting"
  /** Roaming isn't installed. */
  | "missing"
  /** Roaming is too old to follow hands and bodies. */
  | "outdated"
  /** Roaming isn't tracking. */
  | "stopped"
  /** It is tracking, but has sent nothing yet: nobody is in view, or it doesn't follow hands. */
  | "waiting"
  | "tracking";

/** What Roaming saw in one picture of its camera. Replaced (never mutated) by the next one. */
export type RoamingFrame = {
  /** performance.now() when it came. */
  at: number;
  /** Up to two hands, their points placed like `Hand.points`. */
  hands: Vec3[][];
  body: {
    /** The same measures as BodyReader's in apps/bodymin. */
    height: number;
    speed: number;
    away: number;
    posture: "standing" | "bending" | "sitting" | "lying";
    walking: boolean;
    /** Steps since Roaming started tracking. */
    steps: number;
    /** 33 pose points, 0..1 from the top left corner of the mirrored picture. */
    points: { x: number; y: number; z: number; visibility: number }[];
  } | null;
};

/** A step or a movement that Roaming noticed, with its step sensor or its camera. */
export type RoamingMove = {
  /** Roaming's motion_type: "walking", "jumping"... New ones may come. */
  type: string;
  /** From the player's point of view: "left", "up"... */
  direction: string;
  /** 0..1 */
  intensity: number;
  /** What noticed it. Null when Roaming stopped, so that nothing moves any more. */
  source: string | null;
};

/** Set while Roaming watches instead of the camera here; `frame` is null when nobody is in view. */
export type RoamingView = {
  frame: RoamingFrame | null;
  /** What came since the last frame drawn here, oldest first. */
  moves: readonly RoamingMove[];
  /** Roaming's picture. It is never seen here, but the hands stand where it saw them. */
  picture: PictureFrame;
};
