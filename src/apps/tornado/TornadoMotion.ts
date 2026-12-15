/**
 * How far past TORNADO RADIUS the TO CENTER dial (and NAV/current pushing
 * outward) may carry the camera from the whirlpool's center, in meters.
 */
export const TORNADO_DISTANCE_BEYOND_RADIUS = 228;

/** The largest live distance to the whirlpool's center for this radius. */
export function tornadoMaxDistance(radius: number): number {
  return Math.max(1, Math.max(0, radius) + TORNADO_DISTANCE_BEYOND_RADIUS);
}

/** Clamp a signed live radius to ±tornadoMaxDistance(radius). */
export function clampLiveRadius(liveRadius: number, radius: number): number {
  const max = tornadoMaxDistance(radius);
  return Math.max(-max, Math.min(max, liveRadius));
}

export function radiusAfterSettingChange(radius: number, previous: number, next: number): number {
  const sign = radius < 0 ? -1 : 1;
  return sign * Math.max(0, Math.min(tornadoMaxDistance(next), Math.abs(radius) + next - previous));
}

export function dragTowardCenter(radius: number, speed: number, dt: number): number {
  return Math.sign(radius) * Math.max(0, Math.abs(radius) - Math.max(0.1, speed) * dt);
}

export function dragFinished(radius: number, elapsed: number, minimumDuration: number): boolean {
  return radius === 0 && elapsed >= minimumDuration;
}
