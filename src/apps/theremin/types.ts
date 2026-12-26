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
};

/** Where the instrument stands, and how big it is (1 = 0.42 m wide). */
export type InstrumentPose = { x: number; y: number; z: number; scale: number; flipped: boolean };
