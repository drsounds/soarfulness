import type { Hand, InstrumentPose } from "@/apps/theremin/types";
import { FINGERS, isFist } from "./fingers";

/** What the pitch hand does to bring the next chord. */
export const CHORD_GESTURES = ["pinch", "fist", "tilt"] as const;
export type ChordGesture = (typeof CHORD_GESTURES)[number];

/** Where a gesture starts to count, and where it is let go. */
const PINCH = [0.75, 0.5];
const TILT = [0.6, 0.4];

/** Whether the hand makes the gesture. `before`: whether it did a moment ago. */
export function makesGesture(hand: Hand, gesture: ChordGesture, before: boolean): boolean {
  const slack = before ? 1 : 0;
  if (gesture === "fist") return isFist(hand.points);
  if (gesture === "tilt") return tiltOf(hand) > TILT[slack];
  return hand.pinch > PINCH[slack];
}

/** 0 with the hand upright, 1 with it lying on its side. */
function tiltOf({ points }: Hand): number {
  const dx = Math.abs(points[9].x - points[0].x);
  const dy = Math.abs(points[9].y - points[0].y);
  return Math.atan2(dx, dy) / (Math.PI / 2);
}

/** Touch has no fingers to bend: the height over the instrument picks one, the lowest first. */
export function touchedFinger(hand: Hand, pose: InstrumentPose): number {
  const height = (hand.points[8].y - pose.y) / pose.scale;
  return Math.max(0, Math.min(FINGERS - 1, Math.floor((height - 0.04) / 0.06)));
}
