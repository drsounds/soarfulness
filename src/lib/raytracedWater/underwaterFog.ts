export function raytracedUnderwaterFogDensity(
  turbidity: number,
  underwater: number,
  raytracedMix: number,
): number {
  const submersion = Math.max(0, Math.min(1, underwater));
  const raytraced = Math.max(0, Math.min(1, raytracedMix));
  return (Math.max(0, turbidity) + 0.02 * raytraced) * submersion * 0.05;
}
