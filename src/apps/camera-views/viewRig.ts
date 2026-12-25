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

/** Share of the way to the goal to move this frame, for a lag of `lag` seconds. */
export function lagStep(dt: number, lag: number): number {
  if (!(lag > 1e-3)) return 1;
  return 1 - Math.exp(-Math.max(0, dt) / lag);
}

/** Shortest signed turn from angle `a` to `b` (radians). */
function angleDelta(a: number, b: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Seconds the bather's measured speed is smoothed over (soft follow look-ahead). */
const VELOCITY_SMOOTHING = 0.25;

const isFixed = (m: CamViewSpec["mode"] | null) => m === "fixedTrack" || m === "zoomFreeze";

/**
 * One view's camera: first person, an orbit round the bather, a fixed spot
 * that tracks the bather (no zoom), a zoom-out that ends frozen still, or a
 * soft chase camera that trails the bather with lag.
 * Keeps state between frames, so use one rig per view.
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
  // Fixed tracking: the spot settings it was placed with (a change re-places it).
  private fixedKey = "";
  // Soft follow.
  private followYaw = 0;
  private readonly followPos = new THREE.Vector3();
  private readonly followQ = new THREE.Quaternion();
  private readonly prevEye = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();

  /** Forget the zoom / spot / follow (the next one starts over from the current view). */
  reset() {
    this.mode = null;
    this.hasLast = false;
  }

  /** True while a zoom-out is still moving out. */
  get zooming() {
    return !this.anchored && this.mode === "zoomFreeze";
  }

  place(eye: EyePose, spec: CamViewSpec, dt: number, presses: number, out: ViewPose): ViewPose {
    const pressed = presses !== this.presses;
    this.presses = presses;
    const prevMode = this.mode;
    this.mode = spec.mode;

    if (spec.mode === "eye") {
      out.position.copy(eye.position);
      out.quaternion.copy(eye.quaternion);
      out.focus = 0;
    } else if (spec.mode === "orbit") {
      orbitOffset(eye.yaw, spec.angle, Math.max(0.3, spec.distance), spec.height, _off);
      out.position.copy(eye.position).add(_off);
      aimAt(out.position, eye.position, out.quaternion);
    } else if (spec.mode === "fixedTrack") {
      this.placeFixedTrack(eye, spec, pressed, prevMode, out);
    } else if (spec.mode === "zoomFreeze") {
      this.placeZoomFreeze(eye, spec, dt, pressed, prevMode, out);
    } else {
      this.placeFollow(eye, spec, dt, pressed || prevMode !== "follow" || !this.hasLast, out);
    }
    if (spec.mode !== "eye") {
      _dir.set(eye.position.x, eye.position.y - AIM_BELOW_EYES, eye.position.z);
      out.focus = out.position.distanceTo(_dir);
    }
    this.prevEye.copy(eye.position);
    this.lastOff.copy(out.position).sub(eye.position);
    this.lastQ.copy(out.quaternion);
    this.hasLast = true;
    return out;
  }

  /**
   * No zoom: the camera is put at the view's spot round the bather and
   * stays there, turning to keep the bather in view. Pressing PLACE AGAIN,
   * or changing the side, distance or height, puts it at the spot again
   * from where the bather is now.
   */
  private placeFixedTrack(
    eye: EyePose,
    spec: CamViewSpec,
    pressed: boolean,
    prevMode: CamViewSpec["mode"] | null,
    out: ViewPose,
  ) {
    const key = `${spec.angle}|${spec.distance}|${spec.height}`;
    // Coming from frozen keeps its spot (frozen → tracking just starts turning).
    const keep = prevMode === "zoomFreeze" && this.anchored && this.hasLast;
    if (!keep && (pressed || prevMode !== "fixedTrack" || key !== this.fixedKey || !this.hasLast)) {
      orbitOffset(eye.yaw, spec.angle, Math.max(0.3, spec.distance), spec.height, _off);
      this.anchor.copy(eye.position).add(_off);
    }
    this.fixedKey = key;
    this.anchored = true;
    out.position.copy(this.anchor);
    aimAt(out.position, eye.position, out.quaternion);
    this.frozenQ.copy(out.quaternion);
  }

  /** Zooms out from wherever the view was, then stops still. */
  private placeZoomFreeze(
    eye: EyePose,
    spec: CamViewSpec,
    dt: number,
    pressed: boolean,
    prevMode: CamViewSpec["mode"] | null,
    out: ViewPose,
  ) {
    // Tracking → frozen keeps the spot and freezes the current look.
    if (!pressed && prevMode === "fixedTrack" && this.anchored) {
      this.frozenQ.copy(this.lastQ);
    } else if (pressed || !isFixed(prevMode)) {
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
    if (this.anchored) {
      out.position.copy(this.anchor);
      out.quaternion.copy(this.frozenQ);
      return;
    }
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

  /**
   * Soft follow (chase cam): the spot behind/beside the bather swings round
   * after their heading with FOLLOW TURN LAG, the camera glides toward it
   * with FOLLOW LAG, and its aim settles with AIM LAG on a point LOOK AHEAD
   * seconds along the bather's movement.
   */
  private placeFollow(
    eye: EyePose,
    spec: CamViewSpec,
    dt: number,
    restart: boolean,
    out: ViewPose,
  ) {
    const step = Math.min(Math.max(0, dt), 0.1);
    if (restart) {
      this.followYaw = eye.yaw;
      this.velocity.set(0, 0, 0);
      this.prevEye.copy(eye.position);
      if (this.hasLast) {
        this.followPos.copy(eye.position).add(this.lastOff);
        this.followQ.copy(this.lastQ);
      } else {
        orbitOffset(eye.yaw, spec.angle, Math.max(0.3, spec.distance), spec.height, _off);
        this.followPos.copy(eye.position).add(_off);
        aimAt(this.followPos, eye.position, this.followQ);
      }
    }
    // The bather's movement, smoothed (for the look-ahead).
    if (step > 1e-4) {
      _dir.copy(eye.position).sub(this.prevEye).divideScalar(step);
      // A jump (respawn, scene change) isn't movement.
      if (_dir.lengthSq() > 200 * 200) _dir.set(0, 0, 0);
      this.velocity.lerp(_dir, lagStep(step, VELOCITY_SMOOTHING));
    }
    this.followYaw += angleDelta(this.followYaw, eye.yaw) * lagStep(step, spec.followTurnLag);
    const dist = Math.max(0.3, spec.distance);
    orbitOffset(this.followYaw, spec.angle, dist, spec.height, _off);
    _target.copy(eye.position).add(_off);
    // Too far behind (a jump, or a very long lag at speed): catch up at once.
    if (this.followPos.distanceTo(_target) > Math.max(60, dist * 20)) {
      this.followPos.copy(_target);
    } else {
      this.followPos.lerp(_target, lagStep(step, spec.followLag));
    }
    out.position.copy(this.followPos);
    // Aim at the bather, ahead along their (level) movement.
    _off.set(this.velocity.x, 0, this.velocity.z).multiplyScalar(spec.followLookAhead);
    _dir.copy(eye.position).add(_off);
    aimAt(out.position, _dir, _q);
    this.followQ.slerp(_q, lagStep(step, spec.followAimLag));
    out.quaternion.copy(this.followQ);
  }
}
