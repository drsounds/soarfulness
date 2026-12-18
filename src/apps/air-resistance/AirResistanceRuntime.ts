import type { AppRuntime } from "@/core/apps/types";
import type { AirResistanceInput } from "@/apps/wind/wind";
import { airInput } from "./airResistance";
import type { AirResistanceSettings } from "./settings";

/**
 * LUFTMOTSTÅND inside the render loop. It has no scene objects; once per
 * frame, just before the wind sound, input() turns the settings and the
 * camera's height into the extra air the wind sound hears
 * (apps/wind/WindRuntime.ts sound()).
 */
export class AirResistanceRuntime implements AppRuntime<AirResistanceSettings> {
  private t = 0;

  /** Null when LUFTMOTSTÅND is off, so the wind sound behaves as before. */
  input(
    dt: number,
    heightAboveWater: number,
    s: Readonly<AirResistanceSettings>,
  ): AirResistanceInput | null {
    this.t += dt;
    if (!s.airResistanceOn) return null;
    return airInput(s, heightAboveWater, this.t);
  }

  dispose() {
    this.t = 0;
  }
}
