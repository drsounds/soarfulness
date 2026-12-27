import { expect, test } from "bun:test";
import type { RoamingMove } from "@/apps/theremin/types";
import { activityOf } from "./BodyReader";
import { MovementReader } from "./MovementReader";

const FPS = 30;
const move = (type: string, intensity = 0.5, direction = "forward", source = "step_sensor") =>
  ({ type, intensity, direction, source }) as RoamingMove;
const idle = move("idle", 0, "none");

/** Plays `seconds`, with what Roaming sends at each frame, and returns every reading. */
function play(reader: MovementReader, seconds: number, at: (frame: number) => RoamingMove[]) {
  return Array.from({ length: seconds * FPS }, (_, i) => reader.read(at(i), i / FPS, 1 / FPS));
}
const steps = (readings: ReturnType<typeof play>) => readings.filter((r) => r?.step).length;

test("nothing noticed is no reading, and neither is a Roaming that stopped", () => {
  const reader = new MovementReader();
  expect(reader.read([], 0, 0.03)).toBeNull();
  expect(reader.read([move("walking")], 0.1, 0.03)).not.toBeNull();
  expect(reader.read([{ ...idle, source: null }], 0.2, 0.03)).toBeNull();
});

test("every step counts once", () => {
  // Two steps a second, each followed by a change of pace.
  const at = (i: number) => (i % 15 === 0 || i % 15 === 3 ? [move("walking")] : []);
  const readings = play(new MovementReader(), 4, at);
  expect(steps(readings)).toBe(8);
  expect(activityOf(readings.at(-1)!)).toBe("walking");
});

test("the camera and the step sensor don't both count the same walk", () => {
  const at = (i: number) =>
    i % 15 === 0
      ? [move("walking")]
      : i % 15 === 8
        ? [move("walking", 0.4, "forward", "camera")]
        : [];
  expect(steps(play(new MovementReader(), 4, at))).toBe(8);
});

test("moving more is louder, and standing still is still", () => {
  const speed = (m: RoamingMove) => play(new MovementReader(), 1, () => [m]).at(-1)!.speed;
  expect(speed(move("running", 0.9))).toBeGreaterThan(speed(move("walking", 0.5)));
  expect(speed(idle)).toBe(0);
});

test("up is higher than down, and right than left", () => {
  const height = (m: RoamingMove) => play(new MovementReader(), 1, () => [m]).at(-1)!.height;
  expect(height(move("raising", 0.5, "up"))).toBeGreaterThan(0.75);
  expect(height(move("raising", 0.5, "down"))).toBeLessThan(0.2);
  expect(height(move("jumping", 0.5, "up"))).toBeGreaterThan(0.95);
  expect(height(move("leaning", 0.5, "right"))).toBeGreaterThan(
    height(move("leaning", 0.5, "left")) + 0.2,
  );
  expect(height(move("walking", 0.5, "right"))).toBeGreaterThan(height(move("walking", 0.5)));
});

test("a movement the app doesn't know keeps the note", () => {
  const reader = new MovementReader();
  const before = play(reader, 1, () => [move("jumping", 0.5, "up")]).at(-1)!.height;
  expect(reader.read([move("twirling")], 1, 0.03)!.height).toBeCloseTo(before, 1);
});
