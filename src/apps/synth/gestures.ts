import type { Hand } from "@/apps/theremin/types";
import { clamp } from "@/apps/theremin/util";
import type { GestureSettings, GestureTarget } from "./settings";

/** How far gestures push each target, 0..1; missing when none is assigned to it (or no hand). */
export type Pushes = Partial<Record<Exclude<GestureTarget, "none">, number>>;

/** 0 with the hand upright, 1 with it lying on its side. */
export function tiltOf(hand: Hand): number {
  const wrist = hand.points[0];
  const middle = hand.points[9];
  const angle = Math.atan2(Math.abs(middle.x - wrist.x), Math.abs(middle.y - wrist.y));
  return Math.min(1, angle / (Math.PI / 2));
}

/** Pinching and tilting steer the sound while playing. */
export function readGestures(hands: readonly Hand[], s: Readonly<GestureSettings>): Pushes {
  const pushes: Pushes = {};
  const set = (target: GestureTarget, amount: number) => {
    if (target !== "none") pushes[target] = clamp(amount * s.synthGestureAmount, 0, 1);
  };
  for (const hand of hands) {
    if (hand.role === "pitch") {
      set(s.synthTiltPitch, tiltOf(hand));
      set(s.synthPinchPitch, hand.pinch);
    } else {
      set(s.synthPinchVolume, hand.pinch);
    }
  }
  return pushes;
}
