import type { NaturalBuoyancyState } from "@/apps/player-v2/bodyPhysics";

// Native build stand-in: the app is not installed, so it never acts.
export function playerV2Active(): boolean {
  return false;
}
export function playerV2BeltLift(): number {
  return 0;
}
export function playerV2NaturalBuoyancy(): boolean {
  return false;
}
export function playerV2BuoyancyStep(
  _s: unknown,
  state: NaturalBuoyancyState,
): NaturalBuoyancyState {
  return state;
}
