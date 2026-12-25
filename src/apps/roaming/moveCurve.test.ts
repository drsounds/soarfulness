import { describe, expect, it } from "bun:test";
import {
  DEFAULT_WAVE_HEIGHT_CURVE,
  DEFAULT_WAVE_SPEED_CURVE,
  evaluateMoveCurve,
  MOVE_CURVE_MAX_POINTS,
  sanitizeMoveCurve,
} from "./moveCurve";
import { RoamingMotion } from "./RoamingMotion";
import { RoamingRuntime } from "./RoamingRuntime";
import { ROAMING_DEFAULTS } from "./settings";

describe("MOVEMENT WAVES curves", () => {
  it("passes through every point and stays monotone between rising points", () => {
    const pts = sanitizeMoveCurve(DEFAULT_WAVE_HEIGHT_CURVE);
    for (const p of pts) expect(evaluateMoveCurve(pts, p.x)).toBeCloseTo(p.y, 6);
    let prev = -Infinity;
    for (let i = 0; i <= 100; i++) {
      const y = evaluateMoveCurve(pts, i / 100);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = y;
    }
  });

  it("does not overshoot a flat stretch", () => {
    const pts = sanitizeMoveCurve([
      { x: 0, y: 1 },
      { x: 0.4, y: 3 },
      { x: 0.7, y: 3 },
      { x: 1, y: 1 },
    ]);
    for (let i = 40; i <= 70; i++) expect(evaluateMoveCurve(pts, i / 100)).toBeCloseTo(3, 6);
  });

  it("sanitizes junk: pins the ends, sorts, clamps and caps the points", () => {
    expect(sanitizeMoveCurve("nope", DEFAULT_WAVE_SPEED_CURVE)).toEqual(DEFAULT_WAVE_SPEED_CURVE);
    const s = sanitizeMoveCurve([
      { x: 0.8, y: 9 },
      { x: 0.2, y: -1 },
      { x: "a", y: 1 },
    ]);
    expect(s).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 4 },
    ]);
    const many = Array.from({ length: 20 }, (_, i) => ({ x: i / 19, y: 1 }));
    const capped = sanitizeMoveCurve(many);
    expect(capped.length).toBe(MOVE_CURVE_MAX_POINTS);
    expect(capped[0].x).toBe(0);
    expect(capped[capped.length - 1].x).toBe(1);
  });
});

describe("movement level", () => {
  it("rises with the motion and glides back when it stops", () => {
    const m = new RoamingMotion();
    m.push({ motionType: "running", direction: "forward", intensity: 1 }, true);
    const p = { on: false, maxSpeed: 0, accel: 0.8, glide: 2.5, sideways: true };
    for (let i = 0; i < 300; i++) {
      m.step(1 / 60, p);
      m.sinceEvent = 0;
    }
    // Moves even while the bather is not moved (on: false).
    expect(m.level).toBeGreaterThan(0.95);
    m.push({ motionType: "idle", direction: "none", intensity: 0 }, true);
    m.step(1 / 60, p);
    const after = m.level;
    expect(after).toBeGreaterThan(0.9);
    for (let i = 0; i < 1200; i++) m.step(1 / 60, p);
    expect(m.level).toBe(0);
  });
});

describe("RoamingRuntime MOVEMENT WAVES", () => {
  it("keeps the multipliers at 1 while off and fades them in with movement", () => {
    const rt = new RoamingRuntime();
    const s = { ...ROAMING_DEFAULTS, roamingOn: true, roamingMoveOn: false };
    rt.motion.push({ motionType: "running", direction: "forward", intensity: 1 }, true);
    for (let i = 0; i < 300; i++) {
      // The bather stays put with MOVE off.
      const d = rt.step(1 / 60, true, 5, 0, s);
      expect(d).toEqual({ dx: 0, dz: 0 });
      rt.motion.sinceEvent = 0;
    }
    expect(rt.waveMul).toEqual({ amp: 1, speed: 1, tempo: 1, travel: 1 });
    const on = { ...s, roamingWavesOn: true };
    for (let i = 0; i < 300; i++) {
      rt.step(1 / 60, true, 5, 0, on);
      rt.motion.sinceEvent = 0;
    }
    expect(rt.waveMul.amp).toBeCloseTo(2, 1);
    expect(rt.waveMul.speed).toBeCloseTo(1.5, 1);
    rt.dispose();
  });
});
