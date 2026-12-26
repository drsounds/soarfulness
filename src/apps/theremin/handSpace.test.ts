import { describe, expect, test } from "bun:test";
import type { InstrumentPose, Vec3 } from "./types";
import { assignRoles, coverFov, focalPixels, pinchOf, placeHand, pointerHand } from "./handSpace";

const video = { width: 1280, height: 720 };
const pose: InstrumentPose = { x: 0, y: 0, z: -0.5, scale: 1, flipped: false };

/** What MediaPipe would report for a hand really standing at `points` (camera space). */
function film(points: Vec3[], fov: number) {
  const f = focalPixels(video.width, video.height, fov);
  return {
    image: points.map((p) => ({
      x: 0.5 + ((p.x / -p.z) * f) / video.width,
      y: 0.5 - ((p.y / -p.z) * f) / video.height,
      z: 0,
    })),
    world: points.map((p) => ({ x: p.x, y: -p.y, z: -p.z })),
  };
}

describe("hand placement", () => {
  test("finds the depth and place of a filmed hand", () => {
    for (const z of [-0.3, -0.6, -1.2]) {
      const real = pointerHand({ x: 0.1, y: 0.05, z }, 1, false);
      const { image, world } = film(real, 70);
      const placed = placeHand(image, world, video, 70, false)!;
      for (const i of [0, 4, 8, 20]) {
        // Within 4 % of the distance: fingers tilted in depth cost a little.
        expect(Math.abs(placed[i].z - real[i].z)).toBeLessThan(0.04 * -z);
        expect(Math.abs(placed[i].x - real[i].x)).toBeLessThan(0.02 * -z);
        expect(Math.abs(placed[i].y - real[i].y)).toBeLessThan(0.02 * -z);
      }
    }
  });

  test("the selfie picture is mirrored", () => {
    const { image, world } = film(pointerHand({ x: 0.1, y: 0, z: -0.5 }, 1, false), 70);
    const a = placeHand(image, world, video, 70, false)!;
    const b = placeHand(image, world, video, 70, true)!;
    expect(b[8].x).toBeCloseTo(-a[8].x);
  });

  test("the 3D camera lines up with a cropped video", () => {
    // Portrait phone, landscape video: only the middle is seen, the full height is.
    const fov = coverFov(video, { width: 400, height: 800 }, 70);
    const f = focalPixels(1280, 720, 70);
    expect(Math.tan((fov * Math.PI) / 360)).toBeCloseTo(360 / f);
  });

  test("a touching thumb and index finger is a pinch", () => {
    const hand = pointerHand({ x: 0, y: 0, z: -0.5 }, 1, false);
    expect(pinchOf(hand)).toBeGreaterThan(0.8);
    const open = hand.map((p, i) => (i === 8 ? { ...p, y: p.y + 0.09 } : p));
    expect(pinchOf(open)).toBeLessThan(0.1);
  });
});

describe("roles", () => {
  const at = (x: number) => pointerHand({ x: x - 0.04, y: 0, z: -0.5 }, 1, false);
  test("two hands: the one by the rod plays pitch", () => {
    expect(assignRoles([at(-0.2), at(0.2)], pose, null)).toEqual(["volume", "pitch"]);
    expect(assignRoles([at(-0.2), at(0.2)], { ...pose, flipped: true }, null)).toEqual([
      "pitch",
      "volume",
    ]);
  });
  test("one hand keeps its role near the border", () => {
    expect(assignRoles([at(0.1)], pose, null)).toEqual(["pitch"]);
    expect(assignRoles([at(-0.3)], pose, null)).toEqual(["volume"]);
    expect(assignRoles([at(-0.15)], pose, "pitch")).toEqual(["pitch"]);
    expect(assignRoles([at(-0.13)], pose, "volume")).toEqual(["volume"]);
  });
});
