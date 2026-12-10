import { describe, expect, test } from "bun:test";
import { addOceanSwell, type OceanWaveComponent } from "./fftOceanSpectrum";

const components: OceanWaveComponent[] = [
  { kx: 0.1, kz: 0.05, amplitude: 2, omega: 0.5, phase: 0 },
];

describe("additive ocean swell", () => {
  test("leaves any base waveform unchanged when disabled", () => {
    expect(addOceanSwell(3, components, 0, 0, 0, 1, 0)).toBe(3);
    expect(addOceanSwell(3, null, 0, 0, 0, 1, 1)).toBe(3);
  });

  test("adds the long wave to the base with independent height and time", () => {
    expect(addOceanSwell(3, components, 0, 0, 0, 1, 0.5)).toBeCloseTo(4);
    expect(addOceanSwell(3, components, 0, 0, Math.PI, 1, 0.5)).toBeCloseTo(3);
    expect(addOceanSwell(3, components, 0, 0, 0, 1, 1)).toBeCloseTo(5);
  });

  test("uses the same frequency scaling as the rendered spectrum", () => {
    expect(addOceanSwell(3, components, 10, 0, 0, 2, 1)).toBeCloseTo(3 + 2 * Math.cos(2));
  });
});
