import type * as THREE from "three";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { collectFlowMarkers, type FlowMarkers } from "./SceneFlowMarkers";
import {
  nearestWhirlpool,
  sampleStreams,
  whirlpoolReach,
  whirlpoolVelocity,
  type StreamZone,
  type WhirlpoolZone,
} from "./StreamField";
import type { StreamifySettings } from "./settings";

/** What the host learns from one physics step. */
export type StreamifyStep = {
  /** Displacement (m) to add to the player and the camera. */
  dx: number;
  dz: number;
  /** True on the step the player crosses into a whirlpool's throat. */
  enteredWhirlpool: boolean;
  /** Inside a whirlpool's reach and not having left it: show EXIT WHIRLPOOL. */
  inWhirlpool: boolean;
  /** Carried by a stream: show EXIT CURRENT. */
  inStream: boolean;
  /** The current here (direction x strength, length 0..1), for turning the view. */
  flowX: number;
  flowZ: number;
};

/** A whirlpool the water shader should draw, in world space. */
export type SceneWhirlpoolVisual = {
  cx: number;
  cz: number;
  /** Throat width for the shader's funnel (same units as tornadoOpening). */
  opening: number;
  /** 0..1, fades the funnel out with distance. */
  blend: number;
};

const NO_STEP: StreamifyStep = {
  dx: 0,
  dz: 0,
  enteredWhirlpool: false,
  inWhirlpool: false,
  inStream: false,
  flowX: 0,
  flowZ: 0,
};

/** The funnel's throat as a share of the marker's radius. */
const OPENING_PER_RADIUS = 0.5;
/** The funnel is drawn within this many radii, fading out by the second. */
const VISUAL_NEAR = 6;
const VISUAL_FAR = 10;
/** A stream counts as "in" once this much of it reaches the player. */
const IN_STREAM_WEIGHT = 0.3;

/**
 * STRÖMMAR: finds the scene's "stream" and "whirlpool" objects, carries the
 * player along the streams and pulls them into the whirlpools. The host calls
 * `step()` inside its physics step (like HAVSDRIFT) and reads `visual()` for
 * the ocean shader, so a scene's whirlpool is drawn in every camera mode.
 */
export class StreamifyRuntime implements AppRuntime<StreamifySettings> {
  private model: THREE.Object3D | null = null;
  private markers: FlowMarkers = { streams: [], whirlpools: [] };
  private streams: StreamZone[] = [];
  private whirlpools: WhirlpoolZone[] = [];
  private markersShown: boolean | null = null;
  private enabled = true;
  // How far the waves are turned to the stream (0..1) and the heading they
  // are turned to (radians), both eased so entering or leaving a stream
  // swings the swell round instead of snapping it.
  private waveBlend = 0;
  private waveAngle = 0;

  // Leaving on purpose: the stream / whirlpool is ignored until the player
  // is clear of it, so the exit button never fights the pull.
  private leftWhirlpool = -1;
  private leftStream = false;
  private wasInside = false;

  startup() {
    this.enabled = true;
    this.markersShown = null;
  }

  shutdown() {
    this.enabled = false;
    this.waveBlend = 0;
    this.wasInside = false;
    this.leftWhirlpool = -1;
    this.leftStream = false;
    this.setMarkersVisible(true);
    this.markersShown = null;
  }

  /** Each frame: follow the loaded scene and refresh the world zones. */
  frame(ctx: FrameContext, s: Readonly<StreamifySettings>) {
    if (ctx.model !== this.model) this.adopt(ctx.model);
    this.refreshZones();
    const show = s.streamifyShowMarkers;
    if (show !== this.markersShown) {
      this.setMarkersVisible(show);
      this.markersShown = show;
    }
  }

  /** One physics step at the player's position (x, z). */
  step(
    dt: number,
    x: number,
    z: number,
    allowed: boolean,
    spin: number,
    s: Readonly<StreamifySettings>,
  ): StreamifyStep {
    if (!this.enabled || !s.streamifyOn || !allowed || dt <= 0) {
      this.wasInside = false;
      return NO_STEP;
    }
    let dx = 0;
    let dz = 0;

    // Streams: carry the player along the flow.
    const flow = sampleStreams(this.streams, x, z, s.streamifyReach);
    if (flow.weight < 0.05) this.leftStream = false;
    const inStream = flow.weight >= IN_STREAM_WEIGHT && !this.leftStream;
    if (!this.leftStream && flow.weight > 0) {
      // Strength falls off with distance from the nearest arrow.
      dx += flow.dirX * flow.weight * s.streamifySpeed * dt;
      dz += flow.dirZ * flow.weight * s.streamifySpeed * dt;
    }

    // Whirlpools: pull harder the closer the player gets.
    let inWhirlpool = false;
    let entered = false;
    const near = nearestWhirlpool(this.whirlpools, x, z);
    if (near) {
      const w = this.whirlpools[near.index];
      const params = { pull: s.streamifyWhirlpoolPull, reach: s.streamifyWhirlpoolReach, spin };
      const reach = whirlpoolReach(w, params);
      if (this.leftWhirlpool === near.index && near.dist > reach * 1.05) this.leftWhirlpool = -1;
      if (near.dist < reach && this.leftWhirlpool !== near.index) {
        inWhirlpool = true;
        const pull = whirlpoolVelocity(w, x, z, params);
        let px = pull.vx * dt;
        let pz = pull.vz * dt;
        // Never overshoot the centre in one step.
        const move = Math.hypot(px, pz);
        const cap = near.dist * 0.9;
        if (move > cap && move > 0) {
          px *= cap / move;
          pz *= cap / move;
        }
        dx += px;
        dz += pz;
        entered = !this.wasInside && near.dist < w.radius;
        this.wasInside = near.dist < w.radius;
      } else {
        this.wasInside = false;
      }
    } else {
      this.wasInside = false;
    }
    return {
      dx,
      dz,
      enteredWhirlpool: entered,
      inWhirlpool,
      inStream,
      flowX: inStream ? flow.dirX * flow.weight : 0,
      flowZ: inStream ? flow.dirZ * flow.weight : 0,
    };
  }

  /** True while the waves are (still) turned by a stream, so CPU wave sampling
   *  must follow the shader's direction (like WindRuntime.steersWaves). */
  get steersWaves() {
    return this.waveBlend > 0.002;
  }

  /**
   * The wave heading (radians) for this frame: `currentRad` (already steered
   * by the wind) turned towards the way the streams near (x, z) flow, by how
   * strong they are there. Same convention as the wind: a heading of
   * atan2(x, z) makes the crests travel along (x, z).
   */
  waveDirection(
    dt: number,
    x: number,
    z: number,
    currentRad: number,
    s: Readonly<StreamifySettings>,
  ): number {
    let target = 0;
    if (this.enabled && s.streamifyOn && s.streamifyWaveFollow) {
      const flow = sampleStreams(this.streams, x, z, s.streamifyReach);
      if (flow.weight > 0.01) {
        target = flow.weight;
        const ang = Math.atan2(flow.dirX, flow.dirZ);
        // Take the shortest way round, starting from the heading we hold.
        const from = this.waveBlend > 0.002 ? this.waveAngle : currentRad;
        this.waveAngle = from + Math.atan2(Math.sin(ang - from), Math.cos(ang - from));
      }
    }
    const k = 1 - Math.exp(-dt / 1.5);
    this.waveBlend += (target - this.waveBlend) * k;
    if (this.waveBlend < 0.002 && target === 0) this.waveBlend = 0;
    if (this.waveBlend <= 0) return currentRad;
    const delta = Math.atan2(
      Math.sin(this.waveAngle - currentRad),
      Math.cos(this.waveAngle - currentRad),
    );
    return currentRad + delta * this.waveBlend;
  }

  /** EXIT WHIRLPOOL: let go of the whirlpool the player is in. */
  exitWhirlpool(x: number, z: number) {
    const near = nearestWhirlpool(this.whirlpools, x, z);
    if (near) this.leftWhirlpool = near.index;
    this.wasInside = false;
  }

  /** EXIT CURRENT: stop being carried until the player is clear of the stream. */
  exitStream() {
    this.leftStream = true;
  }

  /** The funnel the water shader should draw round (x, z), if any is near. */
  visual(x: number, z: number, s: Readonly<StreamifySettings>): SceneWhirlpoolVisual | null {
    if (!this.enabled || !s.streamifyOn) return null;
    const near = nearestWhirlpool(this.whirlpools, x, z);
    if (!near) return null;
    const w = this.whirlpools[near.index];
    const t = Math.max(
      0,
      Math.min(1, (near.dist - w.radius * VISUAL_NEAR) / (w.radius * (VISUAL_FAR - VISUAL_NEAR))),
    );
    const blend = 1 - t * t * (3 - 2 * t);
    if (blend <= 0.001) return null;
    return { cx: w.cx, cz: w.cz, opening: Math.max(4, w.radius * OPENING_PER_RADIUS), blend };
  }

  /** True while the loaded scene has any stream or whirlpool object. */
  get hasMarkers() {
    return this.markers.streams.length + this.markers.whirlpools.length > 0;
  }

  dispose() {
    this.setMarkersVisible(true);
    this.model = null;
    this.markers = { streams: [], whirlpools: [] };
    this.streams = [];
    this.whirlpools = [];
  }

  private adopt(model: THREE.Object3D | null) {
    this.model = model;
    this.markers = model ? collectFlowMarkers(model) : { streams: [], whirlpools: [] };
    this.streams = this.markers.streams.map(() => ({
      cx: 0,
      cz: 0,
      dirX: 0,
      dirZ: 0,
      halfLen: 0,
      halfWid: 0,
    }));
    this.whirlpools = this.markers.whirlpools.map(() => ({ cx: 0, cz: 0, radius: 0 }));
    this.leftWhirlpool = -1;
    this.leftStream = false;
    this.wasInside = false;
    this.markersShown = null;
  }

  private refreshZones() {
    this.markers.streams.forEach((m, i) => m.read(this.streams[i]));
    this.markers.whirlpools.forEach((m, i) => m.read(this.whirlpools[i]));
  }

  private setMarkersVisible(visible: boolean) {
    for (const m of this.markers.streams) m.object.visible = visible;
    for (const m of this.markers.whirlpools) m.object.visible = visible;
  }
}
