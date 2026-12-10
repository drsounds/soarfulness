export function swayHeaveNorm(surfaceY: number, waveAmplitude: number): number {
  return waveAmplitude > 0.0001 ? Math.tanh(surfaceY / (waveAmplitude * 1.1)) : 0;
}
