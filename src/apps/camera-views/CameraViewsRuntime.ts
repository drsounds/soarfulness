import * as THREE from "three";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { withEyeOnlyHidden } from "@/lib/eyeOnly";
import { depthOfField } from "./aperture";
import { withLive } from "./liveWindows";
import { mainCamViewSpec, type CameraViewsSettings, type CamViewWindow } from "./settings";
import { ViewRig, yawOfForward, type EyePose, type ViewPose } from "./viewRig";
import { zoomPresses } from "./zoomTrigger";

type WindowView = {
  rig: ViewRig;
  cam: THREE.PerspectiveCamera;
  pose: ViewPose;
  target: THREE.WebGLRenderTarget | null;
  lastDraw: number;
};

const newPose = (): ViewPose => ({
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  focus: 0,
});

/**
 * KAMERAVYER in the render loop. frame() (after SPELARE V2 has put the body
 * at the eyes) remembers where the eyes are; the host then calls place()
 * to move the main camera to the chosen view, depthOfField() for the
 * aperture pass, and renderWindows() after the frame's last render to draw
 * the extra views into their windows.
 */
export class CameraViewsRuntime implements AppRuntime<CameraViewsSettings> {
  private readonly eye: EyePose = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    yaw: 0,
  };
  private readonly mainRig = new ViewRig();
  private readonly mainPose = newPose();
  private readonly windows = new Map<number, WindowView>();
  private settings: Readonly<CameraViewsSettings> | null = null;
  private ran = false;
  private dt = 0;
  private time = 0;
  private bather = 0;
  private readonly fwd = new THREE.Vector3();
  // Copies a window's picture onto its spot on the screen.
  private readonly blitScene = new THREE.Scene();
  private readonly blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blitMat = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
  private readonly blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat);

  constructor() {
    this.blitScene.add(this.blitQuad);
  }

  shutdown() {
    this.ran = false;
    this.mainRig.reset();
    this.disposeWindows();
  }

  frame(f: FrameContext, s: Readonly<CameraViewsSettings>) {
    const cam = f.camera;
    this.eye.position.copy(cam.position);
    this.eye.quaternion.copy(cam.quaternion);
    cam.getWorldDirection(this.fwd);
    this.eye.yaw = yawOfForward(this.fwd);
    this.settings = s;
    this.dt = f.dt;
    this.time = f.time;
    this.ran = true;
  }

  /** Moves the main camera to its view (call after apps.frame()). */
  place(camera: THREE.PerspectiveCamera) {
    this.bather = 0;
    const s = this.settings;
    if (!this.ran || !s) return;
    if (s.camViewMode === "eye") {
      this.mainRig.reset();
      return;
    }
    const p = this.mainRig.place(
      this.eye,
      mainCamViewSpec(s),
      this.dt,
      zoomPresses("main"),
      this.mainPose,
    );
    camera.position.copy(p.position);
    camera.quaternion.copy(p.quaternion);
    camera.updateMatrixWorld();
    this.bather = p.focus;
  }

  /** The aperture pass's numbers for this frame, or null with it off. */
  depthOfField() {
    const s = this.settings;
    if (!this.ran || !s) return null;
    return depthOfField(s.camViewAperture, s.camViewFocus, this.bather, s.camViewMaxBlur);
  }

  /** True when there are windows to draw this frame. */
  hasWindows() {
    return this.ran && !!this.settings && this.settings.camViewWindows.length > 0;
  }

  /**
   * Draws each window's view onto its rectangle of the screen. Each view
   * renders into its own picture at the window FPS and resolution, and is
   * copied onto the screen every frame, so a slower window costs less.
   */
  renderWindows(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ) {
    const s = this.settings;
    if (!this.ran || !s) return;
    const list = s.camViewWindows;
    const seen = new Set<number>();
    for (const w of list) seen.add(w.id);
    for (const [id, v] of this.windows) {
      if (!seen.has(id)) {
        v.target?.dispose();
        this.windows.delete(id);
      }
    }
    if (!list.length) return;
    const canvas = renderer.domElement;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 2 || cssH < 2) return;
    const ratio = renderer.getPixelRatio();
    const res = Math.min(1, Math.max(0.25, s.camViewWindowRes || 0.6));
    const fps = s.camViewWindowFps;

    const prevTarget = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    const shadowAuto = renderer.shadowMap.autoUpdate;
    const prevViewport = renderer.getViewport(new THREE.Vector4());
    const prevScissor = renderer.getScissor(new THREE.Vector4());
    const prevScissorTest = renderer.getScissorTest();
    // The sun's shadow map is already up to date for this frame.
    renderer.shadowMap.autoUpdate = false;
    try {
      for (const stored of list) {
        const w = withLive(stored);
        const v = this.windowView(w);
        const rw = Math.max(1, Math.round(w.w * cssW));
        const rh = Math.max(1, Math.round(w.h * cssH));
        const px = Math.max(1, Math.round(rw * ratio * res));
        const py = Math.max(1, Math.round(rh * ratio * res));
        if (!v.target) {
          v.target = new THREE.WebGLRenderTarget(px, py, { type: THREE.HalfFloatType });
          v.lastDraw = -1e9;
        } else if (v.target.width !== px || v.target.height !== py) {
          v.target.setSize(px, py);
          v.lastDraw = -1e9;
        }
        const pose = v.rig.place(this.eye, w, this.dt, zoomPresses(`window:${w.id}`), v.pose);
        const due = !(fps > 0) || this.time - v.lastDraw >= 1 / fps - 1e-4;
        if (due) {
          v.lastDraw = this.time;
          const c = v.cam;
          c.position.copy(pose.position);
          c.quaternion.copy(pose.quaternion);
          c.fov = w.fov;
          c.aspect = rw / rh;
          // Its own near plane: the bather is often closer than the main one's.
          c.near = Math.min(0.1, camera.near);
          c.far = camera.far;
          c.updateProjectionMatrix();
          c.updateMatrixWorld();
          renderer.setRenderTarget(v.target);
          renderer.setScissorTest(false);
          renderer.autoClear = true;
          // HUVA and other first-person overlays belong to the eye view only.
          withEyeOnlyHidden(() => renderer.render(scene, c));
        }
        // Copy onto the screen at the window's rectangle (y counts from the bottom).
        renderer.setRenderTarget(null);
        const x = Math.round(w.x * cssW);
        const y = Math.round(cssH - (w.y + w.h) * cssH);
        renderer.setViewport(x, y, rw, rh);
        renderer.setScissor(x, y, rw, rh);
        renderer.setScissorTest(true);
        renderer.autoClear = false;
        if (this.blitMat.map !== v.target.texture) {
          if (!this.blitMat.map) this.blitMat.needsUpdate = true;
          this.blitMat.map = v.target.texture;
        }
        renderer.render(this.blitScene, this.blitCam);
      }
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(prevViewport);
      renderer.setScissor(prevScissor);
      renderer.setScissorTest(prevScissorTest);
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = shadowAuto;
    }
  }

  private windowView(w: CamViewWindow): WindowView {
    let v = this.windows.get(w.id);
    if (!v) {
      v = {
        rig: new ViewRig(),
        cam: new THREE.PerspectiveCamera(w.fov, 1, 0.1, 1000),
        pose: newPose(),
        target: null,
        lastDraw: -1e9,
      };
      this.windows.set(w.id, v);
    }
    return v;
  }

  private disposeWindows() {
    for (const v of this.windows.values()) v.target?.dispose();
    this.windows.clear();
  }

  dispose() {
    this.disposeWindows();
    this.blitQuad.geometry.dispose();
    this.blitMat.dispose();
  }
}
