import type { Hand, HandRole, InstrumentPose, Vec3 } from "./types";

// From MediaPipe's landmarks to a hand standing in the scene. Pure functions.

type Landmark = { x: number; y: number; z: number };

/** Palm bones: rigid, so their real length against their length in the picture gives the depth. */
const PALM: readonly (readonly [number, number])[] = [
  [0, 5],
  [0, 9],
  [0, 17],
  [5, 17],
  [1, 5],
  [9, 0],
];
const PALM_POINTS = [0, 5, 9, 13, 17];

/** Focal length in video pixels for a field of view (degrees) along the picture's long side. */
export function focalPixels(videoWidth: number, videoHeight: number, fovDegrees: number): number {
  return Math.max(videoWidth, videoHeight) / 2 / Math.tan((fovDegrees * Math.PI) / 360);
}

/**
 * Vertical field of view (degrees) of the 3D camera that lines up with a video covering a
 * viewport (object-fit: cover), so virtual things sit where they would in the room.
 */
export function coverFov(
  video: { width: number; height: number },
  viewport: { width: number; height: number },
  fovDegrees: number,
): number {
  const cover = Math.max(viewport.width / video.width, viewport.height / video.height);
  const focal = focalPixels(video.width, video.height, fovDegrees) * cover;
  return (2 * Math.atan(viewport.height / 2 / focal) * 180) / Math.PI;
}

/**
 * Places a hand in camera space, metres. `image` is MediaPipe's normalized landmarks, `world` its
 * metric ones (same orientation, origin in the hand). Null when the hand is unusable.
 */
export function placeHand(
  image: readonly Landmark[],
  world: readonly Landmark[],
  video: { width: number; height: number },
  fovDegrees: number,
  mirrored: boolean,
): Vec3[] | null {
  const focal = focalPixels(video.width, video.height, fovDegrees);
  let metres = 0;
  let pixels = 0;
  for (const [a, b] of PALM) {
    metres += Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y);
    pixels += Math.hypot(
      (image[a].x - image[b].x) * video.width,
      (image[a].y - image[b].y) * video.height,
    );
  }
  if (pixels < 1 || metres <= 0) return null;
  const depth = Math.min(3, Math.max(0.08, (focal * metres) / pixels));
  const palmZ = PALM_POINTS.reduce((s, i) => s + world[i].z, 0) / PALM_POINTS.length;
  return image.map((p, i) => {
    const z = Math.max(0.05, depth + world[i].z - palmZ);
    const x = (((p.x - 0.5) * video.width) / focal) * z;
    return { x: mirrored ? -x : x, y: -(((p.y - 0.5) * video.height) / focal) * z, z: -z };
  });
}

/** 0 (thumb and index finger apart) .. 1 (touching), relative to the hand's own size. */
export function pinchOf(points: readonly Vec3[]): number {
  const palm = distance(points[0], points[9]) || 0.09;
  const gap = distance(points[4], points[8]) / palm;
  return Math.max(0, Math.min(1, (0.85 - gap) / 0.65));
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

const centerX = (points: readonly Vec3[]) =>
  PALM_POINTS.reduce((s, i) => s + points[i].x, 0) / PALM_POINTS.length;

/**
 * Decides which antenna each hand plays, by where it is: with two hands, the one nearer the pitch
 * antenna's side plays pitch. A lone hand plays pitch unless it is over by the volume loop, with
 * some slack around the border so it doesn't flicker. MediaPipe's left/right labels are not used:
 * they swap when hands turn or cross.
 */
export function assignRoles(
  hands: readonly Vec3[][],
  instrument: InstrumentPose,
  previousSingle: HandRole | null,
): HandRole[] {
  const side = instrument.flipped ? -1 : 1;
  const along = (p: readonly Vec3[]) => ((centerX(p) - instrument.x) * side) / instrument.scale;
  if (hands.length >= 2) {
    const first = along(hands[0]) >= along(hands[1]);
    return [first ? "pitch" : "volume", first ? "volume" : "pitch"];
  }
  if (hands.length === 0) return [];
  const slack = previousSingle === "pitch" ? -0.03 : previousSingle === "volume" ? 0.03 : 0;
  return [along(hands[0]) >= -0.14 + slack ? "pitch" : "volume"];
}

// A relaxed hand seen from behind, used when playing by touch or mouse. Metres, thumb and index
// fingertip meeting around the origin.
const TEMPLATE: readonly (readonly [number, number, number])[] = [
  [0.045, -0.13, 0],
  [0.012, -0.108, 0.01],
  [-0.008, -0.075, 0.018],
  [-0.014, -0.042, 0.02],
  [-0.01, -0.012, 0.016],
  [0.028, -0.04, 0],
  [0.02, -0.005, 0.006],
  [0.012, 0.012, 0.01],
  [0.004, 0.012, 0.012],
  [0.048, -0.038, 0],
  [0.046, 0.006, 0.002],
  [0.044, 0.034, 0.004],
  [0.042, 0.054, 0.006],
  [0.066, -0.043, 0],
  [0.068, -0.002, 0],
  [0.068, 0.024, 0.002],
  [0.068, 0.042, 0.004],
  [0.082, -0.054, 0],
  [0.088, -0.024, 0],
  [0.092, -0.004, 0],
  [0.094, 0.01, 0.002],
];

/** A stand-in hand whose fingertips are at `at` (touch and mouse playing). */
export function pointerHand(at: Vec3, scale: number, flipped: boolean): Vec3[] {
  const side = flipped ? -1 : 1;
  return TEMPLATE.map(([x, y, z]) => ({
    x: at.x + x * scale * side,
    y: at.y + y * scale,
    z: at.z + z * scale,
  }));
}

/** Thumb and index fingertip meeting point: what a thereminist plays pitch with. */
export function pitchPoint(hand: Hand): Vec3 {
  const a = hand.points[4];
  const b = hand.points[8];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

/** Middle of the palm: what the volume loop reacts to. */
export function palmPoint(hand: Hand): Vec3 {
  const out = { x: 0, y: 0, z: 0 };
  for (const i of PALM_POINTS) {
    out.x += hand.points[i].x / PALM_POINTS.length;
    out.y += hand.points[i].y / PALM_POINTS.length;
    out.z += hand.points[i].z / PALM_POINTS.length;
  }
  return out;
}
