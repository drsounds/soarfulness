import type { AppRuntime } from "@/core/apps/types";
import { decodeGestureMap, type RoamingGestureMap, type RoamingPressAction } from "./gestures";
import { onRoamingMotion } from "./roamingBridge";
import { RoamingGestures, routeEvent, type RoamingRoute } from "./RoamingGestures";
import { RoamingMotion, type RoamingMotionEvent, type RoamingSpeeds } from "./RoamingMotion";
import { evaluateMoveCurve, type MoveCurvePoint } from "./moveCurve";
import type { RoamingSettings } from "./settings";
import { WaveEase } from "./WaveEase";

/** Seconds to fade MOVEMENT WAVES in or out when it is switched. */
const WAVES_FADE = 1.5;

/** What the last physics step did, for the debug window. */
export type RoamingStepInfo = {
  /** ROAMING switched on and the app enabled. */
  on: boolean;
  /** MOVE THE BATHER on. */
  move: boolean;
  /** False while another mode holds the player (GUNGA with the cord). */
  allowed: boolean;
  /** Top speed used, m/s. */
  maxSpeed: number;
  /** World-space push of the last step, m. */
  dx: number;
  dz: number;
};

/** One fired gesture action, for the debug window. */
export type RoamingFired = { seq: number; at: number; action: RoamingPressAction };

const live = new Set<RoamingRuntime>();

/** The live runtime (or null before the scene starts), read by the debug window. */
export function currentRoamingRuntime(): RoamingRuntime | null {
  let last: RoamingRuntime | null = null;
  for (const rt of live) last = rt;
  return last;
}

/**
 * ROAMING inside the physics step: listens to Roaming's broadcasts while
 * switched on and returns the world-space push (m) for this step. The motion
 * is camera-relative like the NAV stick (forward = where you look); the host
 * adds the push to the player position and the camera together.
 */
export class RoamingRuntime implements AppRuntime<RoamingSettings> {
  readonly motion = new RoamingMotion();
  readonly gestures = new RoamingGestures();
  private unsubscribe: (() => void) | null = null;
  private sideways = true;
  private speeds: RoamingSpeeds = { walk: 1, running: 1, lean: 0.5 };
  private mapCode: string | null = null;
  map: RoamingGestureMap = decodeGestureMap("");
  /** How the last event was routed (gesture, action, target). */
  lastRoute: RoamingRoute | null = null;
  /** The last fired gesture actions, newest first, for the debug window. */
  readonly fired: RoamingFired[] = [];
  private firedSeq = 0;
  lastStep: RoamingStepInfo = {
    on: false,
    move: true,
    allowed: true,
    maxSpeed: 0,
    dx: 0,
    dz: 0,
  };
  /**
   * MOVEMENT WAVES: multipliers of the WAVE height and WAVE SPEED for the
   * host to apply (1 = unchanged), from the movement level through the two
   * curves, faded in and out over WAVES_FADE seconds.
   */
  // speed is the WAVE SPEED curve's value; tempo and travel are what it
  // multiplies TEMPO and FÄRDFART by, per roamingWaveSpeedTarget.
  readonly waveMul = { amp: 1, speed: 1, tempo: 1, travel: 1 };
  /** 0..1, how far MOVEMENT WAVES is faded in. */
  private wavesMix = 0;
  /**
   * The curves' x (wave level) and the speed-up / slowdown blend; with
   * SLOWDOWN CURVES off the level is the movement level.
   */
  readonly waveEase = new WaveEase();

  constructor() {
    live.add(this);
  }

  private listen(on: boolean) {
    if (on && !this.unsubscribe) {
      this.unsubscribe = onRoamingMotion((e) => this.handle(e));
    } else if (!on && this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
      // Keep the velocity, so switching off glides to a stop; drop the target.
      this.motion.target.x = this.motion.target.z = 0;
      this.gestures.reset();
    }
  }

  private handle(e: RoamingMotionEvent) {
    const route = routeEvent(e, this.map, this.sideways, this.speeds);
    this.lastRoute = route;
    this.motion.push(e, this.sideways, route.target);
    this.gestures.onEvent(route);
  }

  /**
   * The one-shot gesture actions fired since the last call (wave height,
   * wave direction, sway...), for the host to apply. Empty while ROAMING is
   * off or held.
   */
  takeActions(): RoamingPressAction[] {
    const out = this.gestures.take();
    if (out.length === 0) return out;
    const now = Date.now();
    for (const action of out) {
      this.fired.unshift({ seq: ++this.firedSeq, at: now, action });
    }
    if (this.fired.length > 20) this.fired.length = 20;
    return out;
  }

  /**
   * @param navSpeed top speed (m/s) of the NAV stick right now
   * @param yaw camera yaw (radians), for camera-relative motion
   * @param allowed false while another mode holds the player in place
   */
  step(
    physDt: number,
    allowed: boolean,
    navSpeed: number,
    yaw: number,
    s: Readonly<RoamingSettings>,
  ): { dx: number; dz: number } {
    this.sideways = s.roamingSideways;
    this.speeds = {
      walk: s.roamingWalkSpeed,
      running: s.roamingRunSpeed,
      lean: s.roamingLeanSpeed,
    };
    if (s.roamingGestureMap !== this.mapCode) {
      this.mapCode = s.roamingGestureMap;
      this.map = decodeGestureMap(s.roamingGestureMap);
    }
    this.listen(s.roamingOn);
    const on = s.roamingOn && allowed;
    if (on) this.gestures.tick(physDt, s.roamingRepeat);
    else this.gestures.take(); // nothing fires while held by another mode
    const move = s.roamingMoveOn !== false;
    const maxSpeed = navSpeed * Math.max(0, s.roamingStrength);
    this.lastStep = { on: s.roamingOn, move, allowed, maxSpeed, dx: 0, dz: 0 };
    const d = this.motion.step(physDt, {
      on: on && move,
      maxSpeed,
      accel: s.roamingAccel,
      glide: s.roamingGlide,
      sideways: s.roamingSideways,
    });
    this.stepWaves(physDt, s);
    if (d.dx === 0 && d.dz === 0) return d;
    // Same basis as the NAV stick in routes/index.tsx.
    const fwdX = -Math.sin(yaw),
      fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw),
      rightZ = -Math.sin(yaw);
    const world = {
      dx: d.dx * rightX + d.dz * fwdX,
      dz: d.dx * rightZ + d.dz * fwdZ,
    };
    this.lastStep.dx = world.dx;
    this.lastStep.dz = world.dz;
    return world;
  }

  /** MOVEMENT WAVES: movement level → wave height / speed multipliers. */
  private stepWaves(dt: number, s: Readonly<RoamingSettings>) {
    const want = s.roamingOn && s.roamingWavesOn ? 1 : 0;
    if (dt > 0) {
      const k = Math.min(1, Math.min(dt, 0.25) / WAVES_FADE);
      this.wavesMix =
        want > this.wavesMix
          ? Math.min(want, this.wavesMix + k)
          : Math.max(want, this.wavesMix - k);
    }
    if (this.wavesMix <= 0) {
      this.waveEase.reset();
      this.waveMul.amp = this.waveMul.speed = this.waveMul.tempo = this.waveMul.travel = 1;
      return;
    }
    // Smoothstep the fade so the waves ease in and out of the change.
    const m = this.wavesMix * this.wavesMix * (3 - 2 * this.wavesMix);
    const ease = this.waveEase;
    ease.step(dt, this.motion.level, s.roamingWavesSlowOn === true, s.roamingWaveSlowTime);
    const level = ease.level;
    const w = ease.slowWeight;
    const curve = (up: MoveCurvePoint[], down: MoveCurvePoint[] | undefined) => {
      const a = evaluateMoveCurve(up, level);
      return w > 0 && down ? a + (evaluateMoveCurve(down, level) - a) * w : a;
    };
    this.waveMul.amp = 1 + (curve(s.roamingWaveHeightCurve, s.roamingWaveHeightSlowCurve) - 1) * m;
    this.waveMul.speed = 1 + (curve(s.roamingWaveSpeedCurve, s.roamingWaveSpeedSlowCurve) - 1) * m;
    const target = s.roamingWaveSpeedTarget ?? "tempo";
    this.waveMul.tempo = target === "travel" ? 1 : this.waveMul.speed;
    this.waveMul.travel = target === "tempo" ? 1 : this.waveMul.speed;
  }

  shutdown() {
    this.listen(false);
  }

  dispose() {
    this.listen(false);
    this.motion.reset();
    this.gestures.reset();
    this.wavesMix = 0;
    this.waveEase.reset();
    this.waveMul.amp = this.waveMul.speed = this.waveMul.tempo = this.waveMul.travel = 1;
    live.delete(this);
  }
}
