/** 16-bit PCM WAV from interleaved samples, given in chunks to avoid one huge copy. */
export function encodeWav(
  chunks: Int16Array<ArrayBuffer>[],
  sampleRate: number,
  channels: number,
): Blob {
  const bytes = chunks.reduce((n, c) => n + c.byteLength, 0);
  const v = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  v.setUint32(4, 36 + bytes, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, bytes, true);
  return new Blob([v.buffer, ...chunks], { type: "audio/wav" });
}

/** Float channels (-1..1) to interleaved 16-bit samples. */
export function interleave16(channels: Float32Array[]): Int16Array<ArrayBuffer> {
  const n = channels[0]?.length ?? 0;
  const out = new Int16Array(n * channels.length);
  for (let c = 0; c < channels.length; c++) {
    const data = channels[c];
    for (let i = 0; i < n; i++) {
      const x = Math.max(-1, Math.min(1, data[i]));
      out[i * channels.length + c] = Math.round(x * 32767);
    }
  }
  return out;
}
