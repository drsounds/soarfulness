const NIGHT_AMBIENT = 0.15;

export function floorLightingAmount(sunElevation: number, enabled: boolean): number {
  if (!enabled) return 1;
  const t = Math.min(1, Math.max(0, (sunElevation + 0.05) / 0.2));
  const daylight = t * t * (3 - 2 * t);
  return NIGHT_AMBIENT + (1 - NIGHT_AMBIENT) * daylight;
}
