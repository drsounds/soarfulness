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

/**
 * TORNADO FOLLOW CENTER: the extra yaw (rad) that keeps the whirlpool's
 * center ahead while the orbit carries the camera round it. The heading to
 * the center follows the orbit angle (PI/2 - angle, flipped when the signed
 * radius has carried the camera through the middle); the turn is its change
 * since the whirlpool started (yawBase), wrapped to [-PI, PI) and eased in
 * with blend (0..1). The camera turns by yaw + this, and so must anything
 * that faces where the camera looks, such as the SPELARE V2 body.
 */
export function tornadoFollowYaw(
  angle: number,
  liveRadius: number,
  yawBase: number,
  blend: number,
): number {
  if (!(blend > 0)) return 0;
  const headingToCenter = Math.PI / 2 - angle + (liveRadius < 0 ? Math.PI : 0);
  let d = headingToCenter - yawBase;
  d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return d * blend;
}
