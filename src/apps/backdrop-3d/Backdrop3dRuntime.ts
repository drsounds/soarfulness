import * as THREE from "three";
import type { AppRuntime, FrameContext, SceneAppContext } from "@/core/apps/types";
import { BackdropObjects, type EnvDomeUniforms } from "./BackdropObjects";
import type { Backdrop3dSettings } from "./settings";
import { backdropAnchor } from "./anchor";

/** Height (m) above the water the skybox photos are treated as taken from. */
export const CAPTURE_EYE_HEIGHT = 1.6;

/**
 * 3D-BAKGRUND in the render loop. The host drives it at two points:
 *
 *  - `sync()` where it sets up the env dome: hands over the skybox textures
 *    and gets back the clean plates the dome should show instead (null =
 *    keep the original). Also says whether the dome must be on at all.
 *  - `frame()` with the other apps, after the camera has moved: places the
 *    objects around the capture point for this frame.
 */
export class Backdrop3dRuntime implements AppRuntime<Backdrop3dSettings> {
  private readonly objects: BackdropObjects;
  private on = true;
  private dayTex: THREE.Texture | null = null;
  private nightTex: THREE.Texture | null = null;
  private rotDay = 0;
  private active = false;
  private readonly anchor = new THREE.Vector3();

  constructor(ctx: SceneAppContext) {
    this.objects = new BackdropObjects(ctx.scene);
  }

  /** Share the env dome's shading uniforms (call once, after they're complete). */
  shareEnvUniforms(env: EnvDomeUniforms) {
    this.objects.shareEnvUniforms(env);
  }

  /** True when the objects want the env dome (so it can show the plates). */
  wantsDome(dayTex: THREE.Texture | null, s: Readonly<Backdrop3dSettings>) {
    return this.on && s.backdrop3dOn && dayTex !== null;
  }

  /**
   * Called where the host sets up the env dome, every frame.
   * Returns the textures the dome should sample (the clean plates once
   * they're painted, else the originals).
   */
  sync(
    dayTex: THREE.Texture | null,
    nightTex: THREE.Texture | null,
    rotDay: number,
    rotNight: number,
    s: Readonly<Backdrop3dSettings>,
  ): { day: THREE.Texture | null; night: THREE.Texture | null } {
    this.dayTex = dayTex;
    this.nightTex = nightTex;
    this.rotDay = rotDay;
    this.active = this.wantsDome(dayTex, s);
    if (!this.active || !dayTex) return { day: dayTex, night: nightTex };
    this.objects.analyze(dayTex);
    this.objects.update({
      distance: s.backdrop3dDistance,
      depth: s.backdrop3dDepth,
      depthVariation: s.backdrop3dDepthVariation,
      baseDrop: CAPTURE_EYE_HEIGHT + 6,
      minElevation: (s.backdrop3dMinHeight * Math.PI) / 180,
    });
    // Only swap the dome once every plate it shows is ready, so the
    // objects and the sky behind them change over in the same frame.
    const dayPlate = this.objects.plateFor(dayTex, 0);
    const nightPlate = nightTex ? this.objects.plateFor(nightTex, rotNight - rotDay) : null;
    if (!dayPlate || (nightTex && !nightPlate)) {
      this.active = false;
      return { day: dayTex, night: nightTex };
    }
    return { day: dayPlate, night: nightPlate };
  }

  startup() {
    this.on = true;
  }

  shutdown() {
    this.on = false;
    this.active = false;
    this.objects.hide();
  }

  frame(f: FrameContext, s: Readonly<Backdrop3dSettings>) {
    if (!this.active) {
      this.objects.hide();
      return;
    }
    backdropAnchor(
      f.camera.position,
      f.waterLevel + CAPTURE_EYE_HEIGHT,
      s.backdrop3dParallax,
      s.backdrop3dDistance,
      this.anchor,
    );
    this.objects.draw(true, this.anchor, this.rotDay, this.dayTex, this.nightTex, {
      edgeFade: s.backdrop3dEdgeFade,
      sideFade: s.backdrop3dSideFade,
      debug: s.backdrop3dDebug,
    });
  }

  dispose() {
    this.objects.dispose();
  }
}
