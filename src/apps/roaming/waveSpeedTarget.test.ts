import { describe, expect, it } from "bun:test";
import { effectiveWaveFreq, WAVE_FREQ_MAX } from "@/lib/settingsShared";
import { RoamingRuntime } from "./RoamingRuntime";
import {
  ROAMING_DEFAULTS,
  sanitizeRoamingWaveSpeedTarget,
  type RoamingWaveSpeedTarget,
} from "./settings";

const DT = 1 / 60;

describe("FÄRDFART effectiveWaveFreq", () => {
  it("leaves FREKVENS alone at ×1", () => {
    expect(effectiveWaveFreq(2.58, 1)).toBeCloseTo(2.58, 6);
  });
  it("faster travel = longer crests (lower wavenumber)", () => {
    expect(effectiveWaveFreq(2, 2)).toBeCloseTo(1, 6);
  });
  it("stays under the mesh ceiling and ignores bad input", () => {
    expect(effectiveWaveFreq(3, 0.25)).toBe(WAVE_FREQ_MAX);
    expect(effectiveWaveFreq(1, Number.NaN)).toBe(1);
    expect(effectiveWaveFreq(1, 0)).toBe(1);
  });
});

describe("MOVEMENT WAVES speed target", () => {
  const run = (target: RoamingWaveSpeedTarget) => {
    const rt = new RoamingRuntime();
    const s = {
      ...ROAMING_DEFAULTS,
      roamingOn: true,
      roamingMoveOn: false,
      roamingWavesOn: true,
      roamingWaveSpeedTarget: target,
    };
    rt.motion.push({ motionType: "running", direction: "forward", intensity: 1 }, true);
    for (let i = 0; i < 600; i++) {
      rt.step(DT, true, 5, 0, s);
      rt.motion.sinceEvent = 0;
    }
    const m = { ...rt.waveMul };
    rt.dispose();
    return m;
  };
  it("TEMPO only (default) keeps travel at ×1", () => {
    const m = run("tempo");
    expect(m.speed).toBeGreaterThan(1.2);
    expect(m.tempo).toBe(m.speed);
    expect(m.travel).toBe(1);
  });
  it("TRAVEL only keeps the tempo at ×1", () => {
    const m = run("travel");
    expect(m.tempo).toBe(1);
    expect(m.travel).toBe(m.speed);
  });
  it("BOTH drives both", () => {
    const m = run("both");
    expect(m.tempo).toBe(m.speed);
    expect(m.travel).toBe(m.speed);
  });
  it("sanitizes stored values", () => {
    expect(sanitizeRoamingWaveSpeedTarget("both")).toBe("both");
    expect(sanitizeRoamingWaveSpeedTarget("x")).toBe("tempo");
  });
});
