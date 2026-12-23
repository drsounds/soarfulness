// Pitch-kept tempo change for a looping track, done once on the decoded
// samples so the result can play through a plain AudioBufferSourceNode.
// (An <audio> element with preservesPitch would do it live, but Chromium
// takes Android audio focus for a media element and pauses other apps.)
//
// Overlap-add with Hann windows at 50% overlap: grains are read from the
// input every `hop * rate` samples and written every `hop` samples, so the
// output is `rate` times shorter with the pitch unchanged. Wind and water are
// noise-like, which this simple method handles without audible artifacts.
// Indices wrap around both ends, so the stretched track still loops cleanly.

const GRAIN = 2048;

/** Rounds a tempo to the step a stretched copy is made for (and cached by). */
export function tempoStep(rate: number): number {
  return Math.round(rate * 20) / 20;
}

/** One channel, time-stretched by `rate` (2 = twice as fast). Pure. */
export function stretchChannel(input: Float32Array, rate: number): Float32Array {
  const n = input.length;
  if (n === 0 || Math.abs(rate - 1) < 1e-6) return input.slice();
  const grain = Math.min(GRAIN, n) & ~1;
  if (grain < 4) {
    const len = Math.max(1, Math.round(n / rate));
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) out[i] = input[Math.floor(i * rate) % n];
    return out;
  }
  const hop = grain / 2;
  // A whole number of hops, so every output sample gets exactly two grains,
  // the wrap at the end included.
  const outLen = Math.max(grain, Math.round(n / rate / hop) * hop);
  const out = new Float32Array(outLen);
  const win = new Float32Array(grain);
  // Periodic Hann: two of them at 50% overlap sum to exactly 1.
  for (let i = 0; i < grain; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / grain);
  const frames = outLen / hop;
  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    const a = Math.round(f * hop * rate);
    for (let i = 0; i < grain; i++) {
      out[(o + i) % outLen] += input[(a + i) % n] * win[i];
    }
  }
  return out;
}
