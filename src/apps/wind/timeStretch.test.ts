import { describe, expect, it } from "bun:test";
import { stretchChannel, tempoStep } from "./timeStretch";

const sine = (n: number, period: number) =>
  Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * i) / period));

// Zero crossings per sample: the pitch, which a time-stretch must keep.
const crossRate = (d: Float32Array) => {
  let c = 0;
  for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 !== d[i] < 0) c++;
  return c / d.length;
};

describe("stretchChannel", () => {
  it("changes the length by the tempo and keeps the pitch", () => {
    const input = sine(48000, 100);
    for (const rate of [0.5, 1.5, 2]) {
      const out = stretchChannel(input, rate);
      expect(Math.abs(out.length - input.length / rate)).toBeLessThan(1024);
      expect(crossRate(out)).toBeCloseTo(crossRate(input), 2);
    }
  });

  it("keeps a steady level, the loop seam included", () => {
    const out = stretchChannel(new Float32Array(48000).fill(1), 1.3);
    for (const v of out) expect(v).toBeCloseTo(1, 4);
  });

  it("returns a copy at the natural tempo", () => {
    const input = sine(1000, 50);
    expect(stretchChannel(input, 1)).toEqual(input);
  });

  it("rounds tempos to 0.05 steps", () => {
    expect(tempoStep(1.0001)).toBe(1);
    expect(tempoStep(1.26)).toBe(1.25);
  });
});
