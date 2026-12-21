import {
  eyeAboveWaterWithBelt,
  stepNaturalBuoyancy,
  type NaturalBuoyancyState,
} from "./bodyPhysics";
import type { PlayerV2Settings } from "./settings";

// What the host (routes/index.tsx) asks of SPELARE V2, in one place, so the
// host never reads this app's settings itself. Native builds swap this file
// for src/native-stubs/player-v2/hostBridge.ts (the app is web-only).

/** True while the v2 player is switched on. */
export function playerV2Active(s: Readonly<PlayerV2Settings>): boolean {
  return s.playerV2On === true;
}

/** Metres the float belt lifts the eyes above the wave surface (0 without it). */
export function playerV2BeltLift(s: Readonly<PlayerV2Settings>): number {
  return s.playerV2On && s.playerV2BeltOn
    ? eyeAboveWaterWithBelt(s.playerV2Height, s.playerV2BeltDepth)
    : 0;
}

/** True when the body floats on its own buoyancy (belt off) instead of the wave spring. */
export function playerV2NaturalBuoyancy(s: Readonly<PlayerV2Settings>): boolean {
  return s.playerV2On === true && !s.playerV2BeltOn;
}

/** One belt-off step of the eyes' height (see bodyPhysics.ts). */
export function playerV2BuoyancyStep(
  s: Readonly<PlayerV2Settings>,
  state: NaturalBuoyancyState,
  env: { surfaceY: number; floorY: number; swim: number },
  dt: number,
): NaturalBuoyancyState {
  return stepNaturalBuoyancy(
    state,
    {
      ...env,
      height: s.playerV2Height,
      buoyancy: s.playerV2Buoyancy,
      swimSpeed: s.playerV2SwimSpeed,
      drag: s.playerV2WaterDrag,
    },
    dt,
  );
}
