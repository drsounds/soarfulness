import { expect, test } from "bun:test";
import { parseRoamingFrame, parseRoamingMove, roamingPicture } from "./RoamingFeed";

const hand = Array.from({ length: 63 }, (_, i) => i / 100);
const points = Array.from({ length: 33 }, (_, i) => [i / 33, 0.25, 0, 0.9]).flat();
const body = { height: 0.6, speed: 1, away: 0, posture: "sitting", walking: false, steps: 4 };

test("hands come as points in metres", () => {
  const { hands } = parseRoamingFrame({ left: null, right: hand }, 5);
  expect(hands).toHaveLength(1);
  expect(hands[0]).toHaveLength(21);
  expect(hands[0][1]).toEqual({ x: 0.03, y: 0.04, z: 0.05 });
});

test("the body's points are measured from the top", () => {
  const frame = parseRoamingFrame({ body: { ...body, points } }, 5);
  expect(frame.hands).toEqual([]);
  expect(frame.body).toMatchObject({ height: 0.6, posture: "sitting", steps: 4 });
  expect(frame.body!.points).toHaveLength(33);
  expect(frame.body!.points[0].y).toBe(0.75);
});

test("half a hand or body is none", () => {
  const frame = parseRoamingFrame({ left: hand.slice(3), body: { ...body, points: [1, 2] } }, 5);
  expect(frame).toEqual({ at: 5, hands: [], body: null });
});

test("the picture stands like the view", () => {
  expect(roamingPicture(true)).toMatchObject({ width: 480, height: 640 });
  expect(roamingPicture(false)).toMatchObject({ width: 640, height: 480 });
});

test("moves always have a type and a strength", () => {
  expect(parseRoamingMove({ type: "walking", intensity: 3 })).toMatchObject({ intensity: 1 });
  expect(parseRoamingMove({})).toMatchObject({ type: "idle", direction: "none", intensity: 0 });
});
