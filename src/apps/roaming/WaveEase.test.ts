import { describe, expect, it } from "bun:test";
import { DEFAULT_WAVE_HEIGHT_SLOW_CURVE, DEFAULT_WAVE_SPEED_SLOW_CURVE } from "./moveCurve";
import { RoamingRuntime } from "./RoamingRuntime";
import { ROAMING_DEFAULTS } from "./settings";
import { WaveEase } from "./WaveEase";

const DT = 1 / 60;

describe("WaveEase (SLOWDOWN CURVES)", () => {
  it("follows the movement exactly while off (the old behaviour)", () => {
    const e = new WaveEase();
    for (const m of [0, 0.4, 1, 0.7, 0.2]) {
      for (let i = 0; i < 120; i++) e.step(DT, m, false, 5);
      expect(e.level).toBeCloseTo(m, 3);
      expect(e.slowWeight).toBe(0);
    }
  });

  it("rises with the movement and glides down over SLOWDOWN TIME", () => {
    const e = new WaveEase();
    e.step(DT, 1, true, 6);
    expect(e.level).toBe(1);
    // Two seconds after stopping: about 1/e of the way left (tau = 6/3 s).
    for (let i = 0; i < 120; i++) e.step(DT, 0, true, 6);
    expect(e.level).toBeCloseTo(Math.exp(-1), 2);
    expect(e.slowWeight).toBe(1);
    // Settled ≈ 95 % after SLOWDOWN TIME.
    for (let i = 0; i < 240; i++) e.step(DT, 0, true, 6);
    expect(e.level).toBeLessThan(0.06);
  });

  it("cross-fades back to the speed-up curves when movement picks up", () => {
    const e = new WaveEase();
    e.step(DT, 1, true, 3);
    for (let i = 0; i < 60; i++) e.step(DT, 0.2, true, 3);
    expect(e.slowWeight).toBe(1);
    let prev = e.slowWeight;
    for (let i = 0; i < 120; i++) {
      e.step(DT, 1, true, 3);
      // Never jumps more than one frame of the 0.6 s fade.
      expect(Math.abs(e.slowWeight - prev)).toBeLessThan(0.05);
      prev = e.slowWeight;
    }
    expect(e.slowWeight).toBe(0);
    expect(e.level).toBe(1);
  });
});

describe("RoamingRuntime SLOWDOWN CURVES", () => {
  const run = (slowOn: boolean) => {
    const rt = new RoamingRuntime();
    const s = {
      ...ROAMING_DEFAULTS,
      roamingOn: true,
      roamingMoveOn: false,
      roamingWavesOn: true,
      roamingWavesSlowOn: slowOn,
    };
    rt.motion.push({ motionType: "running", direction: "forward", intensity: 1 }, true);
    for (let i = 0; i < 600; i++) {
      rt.step(DT, true, 5, 0, s);
      rt.motion.sinceEvent = 0;
    }
    expect(rt.waveMul.amp).toBeCloseTo(2, 1);
    rt.motion.push({ motionType: "idle", direction: "none", intensity: 0 }, true);
    const amps: number[] = [];
    let maxJump = 0;
    let prev = rt.waveMul.amp;
    for (let i = 0; i < 60 * 20; i++) {
      rt.step(DT, true, 5, 0, s);
      maxJump = Math.max(maxJump, Math.abs(rt.waveMul.amp - prev));
      prev = rt.waveMul.amp;
      amps.push(rt.waveMul.amp);
    }
    rt.dispose();
    return { amps, maxJump };
  };

  it("keeps the waves up longer than the speed-up curve, without jumps, and settles at ×1", () => {
    const off = run(false);
    const on = run(true);
    const at3s = 60 * 3;
    expect(on.amps[at3s]).toBeGreaterThan(off.amps[at3s] + 0.1);
    expect(on.maxJump).toBeLessThan(0.02);
    expect(on.amps[on.amps.length - 1]).toBeCloseTo(1, 2);
    expect(off.amps[off.amps.length - 1]).toBeCloseTo(1, 2);
  });

  it("slowdown curves share the speed-up curves' ends", () => {
    expect(DEFAULT_WAVE_HEIGHT_SLOW_CURVE[0].y).toBe(1);
    expect(DEFAULT_WAVE_HEIGHT_SLOW_CURVE.at(-1)!.y).toBe(2);
    expect(DEFAULT_WAVE_SPEED_SLOW_CURVE[0].y).toBe(1);
    expect(DEFAULT_WAVE_SPEED_SLOW_CURVE.at(-1)!.y).toBe(1.5);
  });
});
