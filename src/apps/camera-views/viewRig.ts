import * as THREE from "three";
import type { CamViewSpec } from "./settings";

/** Where the bather's eyes are and which way they face this frame. */
export type EyePose = {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** Heading (rad) as the host's yaw: 0 looks along -z, positive turns left. */
  yaw: number;
};

/** The camera pose a view comes out with. */
export type ViewPose = {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** Metres from the camera to the bather (0 in first person). */
  focus: number;
};

/** The point views aim at: a little under the eyes (upper chest). */
export const AIM_BELOW_EYES = 0.3;
/** A zoom-out also rises by this share of its magnitude. */
export const ZOOM_RISE = 0.25;

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _off = new THREE.Vector3();
const _q = new THREE.Quaternion();

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Heading (host convention) of a camera looking along `forward`. */
export function yawOfForward(forward: THREE.Vector3): number {
  return Math.atan2(-forward.x, -forward.z);
}

/**
 * Unit vector from the bather out to the view's side, for a bather facing
 * `yaw`: angle 0 is behind them, 90 their left, 180 in front, 270 right.
 */
export function sideDirection(yaw: number, angleDeg: number, out = new THREE.Vector3()) {
  const a = (angleDeg * Math.PI) / 180;
  // Behind = (sin yaw, 0, cos yaw); left = (-cos yaw, 0, sin yaw).
  const bx = Math.sin(yaw);
  const bz = Math.cos(yaw);
  return out.set(Math.cos(a) * bx - Math.sin(a) * bz, 0, Math.cos(a) * bz + Math.sin(a) * bx);
}

/** Offset from the eyes for a view at `distance` and `height` on that side. */
export function orbitOffset(
  yaw: number,
  angleDeg: number,
  distance: number,
  height: number,
  out = new THREE.Vector3(),
) {
  return sideDirection(yaw, angleDeg, out).multiplyScalar(Math.max(0, distance)).setY(height);
}

function aimAt(from: THREE.Vector3, eye: THREE.Vector3, out: THREE.Quaternion) {
  _target.set(eye.x, eye.y - AIM_BELOW_EYES, eye.z);
  if (from.distanceToSquared(_target) < 1e-6) return out;
  _m.lookAt(from, _target, UP);
  return out.setFromRotationMatrix(_m);
}

/**
 * One view's camera: first person, an orbit round the bather, or a zoom-out
 * that ends at a fixed spot (then tracking the bather, or frozen still).
 * Keeps the zoom's state between frames, so use one rig per view.
 */
export class ViewRig {
  private mode: CamViewSpec["mode"] | null = null;
  private presses = 0;
  private zoomT = 1;
  private anchored = false;
  private readonly startOff = new THREE.Vector3();
  private readonly startQ = new THREE.Quaternion();
  private readonly anchor = new THREE.Vector3();
  private readonly frozenQ = new THREE.Quaternion();
  private readonly lastOff = new THREE.Vector3();
  private readonly lastQ = new THREE.Quaternion();
  private hasLast = false;

  /** Forget the zoom (the next zoom mode starts over from the current view). */
  reset() {
    this.mode = null;
    this.hasLast = false;
  }

  /** True while a zoom-out is still moving out. */
  get zooming() {
    return !this.anchored && (this.mode === "zoomTrack" || this.mode === "zoomFreeze");
  }

  place(eye: EyePose, spec: CamViewSpec, dt: number, presses: number, out: ViewPose): ViewPose {
    const zoomMode = spec.mode === "zoomTrack" || spec.mode === "zoomFreeze";
    const wasZoom = this.mode === "zoomTrack" || this.mode === "zoomFreeze";
    const restart = zoomMode && (presses !== this.presses || !wasZoom);
    // Tracking → frozen keeps the spot and freezes the current look.
    if (wasZoom && spec.mode === "zoomFreeze" && this.mode === "zoomTrack") {
      this.frozenQ.copy(this.lastQ);
    }
    this.presses = presses;
    if (restart) {
      // Start from wherever this view was last (the eyes, if nowhere yet).
      if (this.hasLast) {
        this.startOff.copy(this.lastOff);
        this.startQ.copy(this.lastQ);
      } else {
        this.startOff.set(0, 0, 0);
        this.startQ.copy(eye.quaternion);
      }
      this.zoomT = 0;
      this.anchored = false;
    }
    this.mode = spec.mode;

    if (spec.mode === "eye") {
      out.position.copy(eye.position);
      out.quaternion.copy(eye.quaternion);
      out.focus = 0;
    } else if (spec.mode === "orbit") {
      orbitOffset(eye.yaw, spec.angle, Math.max(0.3, spec.distance), spec.height, _off);
      out.position.copy(eye.position).add(_off);
      aimAt(out.position, eye.position, out.quaternion);
    } else if (this.anchored) {
      out.position.copy(this.anchor);
      if (spec.mode === "zoomTrack") aimAt(out.position, eye.position, out.quaternion);
      else out.quaternion.copy(this.frozenQ);
    } else {
      // Zooming out: from the start toward the far point on the view's side,
      // turning from the start's direction to look back at the bather.
      const time = Math.max(0, spec.zoomTime);
      this.zoomT = time <= 1e-3 ? 1 : Math.min(1, this.zoomT + dt / time);
      const k = easeInOut(this.zoomT);
      const far = Math.max(0.3, spec.distance) + Math.max(0, spec.zoom);
      orbitOffset(eye.yaw, spec.angle, far, spec.height + Math.max(0, spec.zoom) * ZOOM_RISE, _off);
      _off.lerpVectors(this.startOff, _off, k);
      out.position.copy(eye.position).add(_off);
      aimAt(out.position, eye.position, _q);
      out.quaternion.slerpQuaternions(this.startQ, _q, k);
      if (this.zoomT >= 1) {
        this.anchored = true;
        this.anchor.copy(out.position);
        this.frozenQ.copy(out.quaternion);
      }
    }
    if (spec.mode !== "eye") {
      _dir.set(eye.position.x, eye.position.y - AIM_BELOW_EYES, eye.position.z);
      out.focus = out.position.distanceTo(_dir);
    }
    this.lastOff.copy(out.position).sub(eye.position);
    this.lastQ.copy(out.quaternion);
    this.hasLast = true;
    return out;
  }
}
