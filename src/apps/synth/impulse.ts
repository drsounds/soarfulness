import { clamp } from "@/apps/theremin/util";
import { seededRandom } from "./random";
import type { ImpulseSettings, NoiseColor } from "./settings";

export const MAX_IMPULSE_SECONDS = 10;

/** One channel of noise with the given color, roughly -1..1. */
export function noise(color: NoiseColor, length: number, seed: number): Float32Array<ArrayBuffer> {
  const random = seededRandom(seed);
  const out = new Float32Array(length);
  if (color === "white") {
    for (let i = 0; i < length; i++) out[i] = random() * 2 - 1;
  } else if (color === "brown") {
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
      out[i] = last * 3.5;
    }
  } else {
    // Paul Kellet's pink noise filter.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const w = random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      out[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25;
    }
  }
  return out;
}

/** Applies length, decay, damping and direction to raw material (noise or a sample). */
export function shapeImpulse(
  raw: Float32Array,
  s: Readonly<ImpulseSettings>,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const seconds = clamp(s.synthIrLength, 0.02, MAX_IMPULSE_SECONDS);
  const length = Math.max(1, Math.min(raw.length, Math.floor(seconds * sampleRate)));
  const out = new Float32Array(length);
  const steepness = clamp(s.synthIrDecay, 0, 1) * 13.8; // 1 = -120 dB at the end
  const damping = clamp(s.synthIrDamping, 0, 1);
  const fade = Math.min(length, Math.floor(0.01 * sampleRate));
  let low = 0;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    // The low-pass closes as the tail goes on, the way rooms swallow treble first.
    const cutoff = 18000 * (1 - damping * 0.85) * Math.exp(-damping * 5 * t) + 120;
    low += (1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate)) * (raw[i] - low);
    const end = Math.min(1, (length - i) / fade);
    out[i] = (damping > 0 ? low : raw[i]) * Math.exp(-steepness * t) * end;
  }
  if (s.synthIrReverse) out.reverse();
  return out;
}

/** Scales the impulse so different ones come out about equally loud. */
export function normalizeImpulse(channels: Float32Array[]) {
  let energy = 0;
  for (const c of channels) for (const x of c) energy += x * x;
  const gain = 1 / Math.sqrt(energy / channels.length || 1);
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= gain;
}
