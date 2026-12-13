import type { AppRuntime, FrameContext } from "@/core/apps/types";
import type { WaveShapeSettings } from "./settings";
import { buildWaveShapeLut, sampleWaveShapeLut, WAVE_SHAPE_LUT_SIZE } from "./waveCurve";

/**
 * VÅGKURVA in the render loop: keeps the lookup table in step with the drawn
 * curve and eases `mix` (0 = usual SPETS-shaped sine, 1 = the drawn curve)
 * when the switch flips, so the sea morphs instead of jumping. The host
 * copies `lut`/`mix` into the ocean shader (uShapeLut/uShapeMix) and its JS
 * waveHeight() samples the same table through `sample()`, so the camera's
 * buoyancy rides exactly the surface that is drawn.
 */
export class WaveShapeRuntime implements AppRuntime<WaveShapeSettings> {
  readonly lut = new Float32Array(WAVE_SHAPE_LUT_SIZE);
  mix = 0;
  /** Bumped whenever `lut` changes, so the host only re-uploads then. */
  version = 0;
  private lastPoints: unknown = null;
  private lastInterp: unknown = null;

  frame(frame: FrameContext, s: Readonly<WaveShapeSettings>) {
    if (s.waveShapePoints !== this.lastPoints || s.waveShapeInterp !== this.lastInterp) {
      this.lastPoints = s.waveShapePoints;
      this.lastInterp = s.waveShapeInterp;
      buildWaveShapeLut(s.waveShapePoints, s.waveShapeInterp, this.lut);
      this.version++;
    }
    const target = s.waveShapeOn ? 1 : 0;
    this.mix += (target - this.mix) * Math.min(1, frame.dt * 4);
    if (Math.abs(this.mix - target) < 1e-3) this.mix = target;
  }

  /** Curve height at a wave phase (radians, sin() convention). */
  sample(theta: number): number {
    return sampleWaveShapeLut(this.lut, theta);
  }

  shutdown() {
    this.mix = 0;
  }

  dispose() {}
}
