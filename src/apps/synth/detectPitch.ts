/**
 * The pitch of a recorded sample in Hz, or null when it has none (noise, drums, chords). Used to
 * guess a sample's root note, so its grains play in tune with the hands. Normalized
 * autocorrelation on the loudest window.
 */
export function detectPitch(data: Float32Array, sampleRate: number): number | null {
  const size = Math.min(4096, data.length >> 1);
  if (size < 512) return null;
  let start = 0;
  let loudest = 0;
  for (let at = 0; at + size * 2 <= data.length; at += size) {
    let e = 0;
    for (let i = at; i < at + size * 2; i++) e += data[i] * data[i];
    if (e > loudest) {
      loudest = e;
      start = at;
    }
  }
  if (loudest / (size * 2) < 1e-6) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / 1600));
  const maxLag = Math.min(size - 1, Math.ceil(sampleRate / 55));
  const r = new Float32Array(maxLag + 1);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = start; i < start + size; i++) {
      const a = data[i];
      const b = data[i + lag];
      xy += a * b;
      xx += a * a;
      yy += b * b;
    }
    r[lag] = xy / Math.sqrt(xx * yy + 1e-12);
    if (r[lag] > best) best = r[lag];
  }
  if (best < 0.8) return null;
  // The first peak that is nearly as good as the best one: later ones are octaves below.
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (r[lag] < best * 0.93 || r[lag] < r[lag - 1] || r[lag] < r[lag + 1]) continue;
    const d = r[lag - 1] - 2 * r[lag] + r[lag + 1];
    const shift = d === 0 ? 0 : (0.5 * (r[lag - 1] - r[lag + 1])) / d;
    return sampleRate / (lag + shift);
  }
  return null;
}
