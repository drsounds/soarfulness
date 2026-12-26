import { describe, expect, test } from "bun:test";
import { pointerHand } from "./handSpace";
import { VOLUME_LOOP, PITCH_ANTENNA } from "./mapping";
import { hzToMidi } from "./music";
import { THEREMIN_DEFAULTS, type ThereminSettings } from "./settings";
import { ThereminPlayer } from "./ThereminPlayer";
import type { Hand, HandRole, InstrumentPose } from "./types";

const pose: InstrumentPose = { x: 0, y: 0, z: -0.5, scale: 1, flipped: false };
const hand = (role: HandRole, x: number, y: number): Hand => ({
  role,
  points: pointerHand({ x, y, z: -0.5 }, 1, false),
  pinch: 0,
});
/** Holds the hands still for a while. */
function hold(pitch?: Hand, volume?: Hand, patch: Partial<ThereminSettings> = {}) {
  const player = new ThereminPlayer();
  const s = { ...THEREMIN_DEFAULTS, ...patch };
  for (let i = 0; i < 120; i++) player.play(pitch, volume, pose, s, 1 / 60);
  return player;
}
const near = hand("pitch", PITCH_ANTENNA.x - 0.04, 0.15);
const far = hand("pitch", PITCH_ANTENNA.x - 0.25, 0.15);

describe("theremin player", () => {
  test("closer to the rod is higher, and the note lands near the scale", () => {
    const high = hold(near);
    const low = hold(far);
    expect(high.gain).toBeCloseTo(1, 2);
    expect(high.hz).toBeGreaterThan(low.hz);
    const pulled = hzToMidi(hold(far, undefined, { thereminCorrection: 1 }).hz);
    // A minor pentatonic: A C D E G
    expect([9, 0, 2, 4, 7]).toContain(Math.round(pulled) % 12);
    expect(pulled).toBeCloseTo(Math.round(pulled));
  });

  test("a palm on the loop silences it, and no hands is silence", () => {
    // The palm hangs below and beside the fingertips that pointerHand places.
    const onLoop = hand("volume", VOLUME_LOOP.x - 0.06, VOLUME_LOOP.y + 0.05);
    const above = hand("volume", VOLUME_LOOP.x - 0.06, VOLUME_LOOP.y + 0.4);
    expect(hold(near, onLoop).gain).toBeLessThan(0.05);
    expect(hold(near, above).gain).toBeCloseTo(1, 2);
    expect(hold().gain).toBe(0);
  });

  test("a lone hand and pinching follow their settings", () => {
    expect(hold(near, undefined, { thereminLoneHand: "silent" }).gain).toBe(0);
    expect(hold(near, undefined, { thereminPinch: true }).gain).toBe(0);
    expect(hold({ ...near, pinch: 1 }, undefined, { thereminPinch: true }).gain).toBeCloseTo(1, 2);
  });

  test("a whole body plays when there is no pitch hand", () => {
    const play = (height: number, shift = 0, pitch?: Hand) => {
      const player = new ThereminPlayer();
      const body = { height, volume: 0.5, shift, muffled: 0 };
      const s = { ...THEREMIN_DEFAULTS, thereminCorrection: 1 };
      for (let i = 0; i < 120; i++) player.play(pitch, undefined, pose, s, 1 / 60, null, body);
      return player;
    };
    expect(play(0.5).gain).toBeCloseTo(0.5, 2);
    expect(hzToMidi(play(0).hz)).toBeCloseTo(THEREMIN_DEFAULTS.thereminLow);
    expect(hzToMidi(play(1).hz)).toBeCloseTo(THEREMIN_DEFAULTS.thereminHigh);
    expect(hzToMidi(play(0.5, -12).hz)).toBeCloseTo(hzToMidi(play(0.5).hz) - 12);
    expect(play(0.5, 0, near).gain).toBeCloseTo(1, 2);
  });
});
