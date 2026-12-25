import * as THREE from "three";
import type { AppRuntime, FrameContext, SceneAppContext } from "@/core/apps/types";
import { BodyAnimator } from "./animation";
import { AstralBody } from "./AstralBody";
import { ASTRAL_BODY_AVAILABLE } from "./astralAvailable";
import { clampHeight, REFERENCE_HEIGHT } from "./bodyPhysics";
import { FloatBelt } from "./FloatBelt";
import { sanitizePlayerV2SuitPattern, type PlayerV2Settings } from "./settings";
import { SwimSuit } from "./SwimSuit";
import { SwingHarness } from "./SwingHarness";

/** What the host tells the player about the bather each frame. */
export type PlayerV2Pose = {
  /** Heading (rad), the camera's yaw: the body faces where you look. */
  yaw: number;
  /** True while swinging (GUNGA): the harness shows and carries the body. */
  swinging: boolean;
  /** The swing's tilt (pivot → body), or null to hang straight down. */
  hang: THREE.Quaternion | null;
  /** Metres from the harness up to the swing's pivot. */
  ropeLength: number;
};

/**
 * SPELARE V2 in the render loop: one group at the camera (the astral
 * body's eyes), holding the glowing body, the bathing suit, the float belt
 * and the swing harness. The host passes the pose with setPose() before
 * apps.frame(); the physics side (belt float line, belt-off natural
 * buoyancy) lives in bodyPhysics.ts and runs in the host's float block.
 */
export class PlayerV2Runtime implements AppRuntime<PlayerV2Settings> {
  readonly root = new THREE.Group();
  private readonly body = new AstralBody();
  private readonly suit = new SwimSuit();
  private readonly belt = new FloatBelt();
  private readonly harness = new SwingHarness();
  private readonly scene: THREE.Scene;
  private readonly pose: PlayerV2Pose = {
    yaw: 0,
    swinging: false,
    hang: null,
    ropeLength: 40,
  };
  // The near slice: the app's default near plane (KAMERA NÄRA, ~1.8 m) would
  // clip the body away in first person, so renderNear() draws the part of
  // the player closer than it in its own pass, lit by its own lights, with
  // a small stand-in for the water surface that is clipped away too.
  private readonly nearScene = new THREE.Scene();
  private readonly nearCam = new THREE.PerspectiveCamera();
  private readonly nearSun = new THREE.DirectionalLight(0xffffff, 1.1);
  private readonly nearSky = new THREE.HemisphereLight(0xdfefff, 0x203040, 0.9);
  private readonly nearWater: THREE.Mesh;
  private readonly nearWaterMat: THREE.MeshBasicMaterial;
  private waterY = -1e9;
  private readonly yawQ = new THREE.Quaternion();
  /** Tips round the eyes for the pose's pitch (prone swimming, leaning jog). */
  private readonly frameGroup = new THREE.Group();
  private readonly animator = new BodyAnimator();
  private readonly lastEye = new THREE.Vector3();
  private hasLastEye = false;
  private readonly fwd = new THREE.Vector3();
  private static readonly Y = new THREE.Vector3(0, 1, 0);

  constructor(ctx: SceneAppContext) {
    this.scene = ctx.scene;
    this.root.name = "player-v2";
    this.root.visible = false;
    this.frameGroup.add(this.suit.root, this.belt.root, this.harness.root);
    // Native builds have no astral body (an empty stand-in): the suit, belt
    // and harness are the player there.
    if (ASTRAL_BODY_AVAILABLE) this.frameGroup.add(this.body.group);
    this.root.add(this.frameGroup);
    this.scene.add(this.root);
    this.nearWaterMat = new THREE.MeshBasicMaterial({
      color: "#1a5a7a",
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.nearWater = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.nearWaterMat);
    this.nearWater.rotation.x = -Math.PI / 2;
    this.nearWater.renderOrder = 4;
    this.nearScene.add(this.nearSun, this.nearSun.target, this.nearSky, this.nearWater);
  }

  private readonly down = new THREE.Vector3();

  /** Angle (rad) between the swing's arm and straight down. */
  private swingTilt(q: THREE.Quaternion): number {
    this.down.set(0, -1, 0).applyQuaternion(q);
    return Math.acos(Math.max(-1, Math.min(1, -this.down.y)));
  }

  setPose(p: Partial<PlayerV2Pose>) {
    Object.assign(this.pose, p);
  }

  frame(f: FrameContext, s: Readonly<PlayerV2Settings>) {
    this.root.visible = s.playerV2On;
    if (!s.playerV2On) {
      this.hasLastEye = false;
      return;
    }
    const cam = f.camera;
    // How the eyes move (teleports and respawns aside) drives the animation.
    let speed = 0;
    let vSpeed = 0;
    if (this.hasLastEye && f.dt > 1e-4) {
      const dx = cam.position.x - this.lastEye.x;
      const dy = cam.position.y - this.lastEye.y;
      const dz = cam.position.z - this.lastEye.z;
      speed = Math.hypot(dx, dz) / f.dt;
      vSpeed = dy / f.dt;
      if (speed > 60 || Math.abs(vSpeed) > 60) {
        speed = 0;
        vSpeed = 0;
      }
    }
    this.lastEye.copy(cam.position);
    this.hasLastEye = true;
    const pose = this.animator.update({
      dt: f.dt,
      speed,
      vSpeed,
      eyeAboveWater: f.eyeAboveWater,
      swinging: this.pose.swinging,
      beltOn: s.playerV2BeltOn,
      swingJog: s.playerV2SwingJogOn
        ? {
            speed: s.playerV2SwingJogSpeed,
            intensity: s.playerV2SwingJogIntensity,
            slowBottom: s.playerV2SwingJogSlowBottom,
            slowTop: s.playerV2SwingJogSlowTop,
          }
        : null,
      swingTilt: this.pose.swinging && this.pose.hang ? this.swingTilt(this.pose.hang) : 0,
    });
    this.body.applyPose(pose);
    this.frameGroup.rotation.set(pose.pitch, 0, 0);
    // The eyes are the camera.
    this.root.position.copy(cam.position);
    this.yawQ.setFromAxisAngle(PlayerV2Runtime.Y, this.pose.yaw);
    if (this.pose.swinging && this.pose.hang) {
      this.root.quaternion.copy(this.pose.hang).multiply(this.yawQ);
    } else {
      this.root.quaternion.copy(this.yawQ);
    }
    this.root.scale.setScalar(clampHeight(s.playerV2Height) / REFERENCE_HEIGHT);

    this.body.update(f.time, s.playerV2BodyColor, s.playerV2BodyOpacity, s.playerV2Glow);
    this.suit.update(
      s.playerV2SuitColor,
      sanitizePlayerV2SuitPattern(s.playerV2SuitPattern),
      s.playerV2SuitPatternColor,
      s.playerV2SuitPatternScale,
    );
    this.belt.root.visible = s.playerV2BeltOn;
    this.belt.update(s.playerV2BeltColor);
    this.harness.root.visible = s.playerV2HarnessOn && this.pose.swinging;
    if (this.harness.root.visible) {
      this.harness.update(s.playerV2HarnessColor);
      this.harness.setRope(this.pose.ropeLength / this.root.scale.y);
    }

    // The water surface at the body (eye height minus how far above it the eye is).
    this.waterY = cam.position.y - f.eyeAboveWater;
    this.body.setWater(this.waterY, f.eyeAboveWater >= 0, f.light.waterColor);
    this.nearWaterMat.color.copy(f.light.waterColor);
    this.nearSun.position.copy(f.light.sunDir).multiplyScalar(10);
    this.nearSun.color.copy(f.light.sunColor);

    // Seen from behind: step the camera back (and a little up) along its
    // own view, after the body has been placed at the eyes.
    const d = Number.isFinite(s.playerV2ViewDistance) ? s.playerV2ViewDistance : 0;
    if (d > 0.01) {
      cam.getWorldDirection(this.fwd);
      cam.position.addScaledVector(this.fwd, -d);
      cam.position.y += d * 0.25;
      cam.updateMatrixWorld();
    }
  }

  /**
   * Draws the part of the player that is closer than `camera.near` on top
   * of the finished frame (call right after the frame's last render to the
   * screen). Nothing in the main pass is that close, so clearing depth and
   * drawing on top keeps everything in the right order.
   */
  renderNear(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (!this.root.visible || camera.near <= 0.06) return;
    const parent = this.root.parent;
    const nc = this.nearCam;
    nc.copy(camera, false);
    nc.near = 0.03;
    nc.far = camera.near;
    nc.updateProjectionMatrix();
    nc.updateMatrixWorld(true);
    this.nearWater.position.set(camera.position.x, this.waterY, camera.position.z);
    this.nearWater.scale.setScalar(camera.near + 0.5);
    this.nearScene.environment = this.scene.environment;
    this.nearScene.add(this.root);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.nearScene, nc);
    renderer.autoClear = autoClear;
    (parent ?? this.scene).add(this.root);
  }

  dispose() {
    this.scene.remove(this.root);
    this.nearWater.geometry.dispose();
    this.nearWaterMat.dispose();
    this.body.dispose();
    this.suit.dispose();
    this.belt.dispose();
    this.harness.dispose();
  }
}
