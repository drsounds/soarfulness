import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BodyPose } from "./animation";
import { BODY } from "./skeleton";

// The v2 player's body: a transparent, glowing astral figure. A trunk
// (head, neck, torso) plus jointed arms and legs that animation.ts poses,
// drawn with a fresnel rim glow,
// additively, without writing depth, so the suit and belt it wears hide
// what is behind them and the rest shines through softly. The camera sits
// in its head; the head is drawn front-face only, so from inside it is
// invisible and the view stays clear.

const VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  varying float vWorldY;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vWorldY = (modelMatrix * vec4(position, 1.0)).y;
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vY = position.y;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vN;
  varying vec3 vV;
  varying float vY;
  varying float vWorldY;
  uniform vec3 uColor;
  uniform vec3 uWaterColor;
  uniform float uWaterY;
  uniform float uCamAbove;
  uniform float uOpacity;
  uniform float uGlow;
  uniform float uTime;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));
    float rim = pow(1.0 - facing, 2.2);
    // A slow shimmer running up the body.
    float shimmer = 0.85 + 0.15 * sin(vY * 9.0 - uTime * 1.7);
    float a = uOpacity * (0.18 + rim * (0.9 * uGlow)) * shimmer;
    vec3 col = uColor * (0.55 + rim * 1.5 * uGlow);
    // Seen through the water surface (from above or below), the part on
    // the other side is dimmer and tinted by the water.
    float other = uCamAbove > 0.5 ? step(vWorldY, uWaterY) : step(uWaterY, vWorldY);
    col = mix(col, mix(col, uWaterColor, 0.45), other);
    a *= 1.0 - 0.5 * other;
    gl_FragColor = vec4(col * a, a);
  }
`;

/** A capsule hanging from the joint (origin) straight down `len` metres. */
function segment(len: number, r: number): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 12);
  g.translate(0, -len / 2, 0);
  return g;
}

function blob(c: THREE.Vector3, r: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 20, 14);
  g.applyMatrix4(new THREE.Matrix4().makeScale(sx, sy, sz));
  g.translate(c.x, c.y, c.z);
  return g;
}

/** Torso: a capsule squashed front to back, from the pelvis to the chest. */
function torso(): THREE.BufferGeometry {
  const len = BODY.chest.y - BODY.pelvis.y;
  const g = new THREE.CapsuleGeometry(0.15, len, 8, 20);
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.12, 1, 0.74));
  g.translate(0, (BODY.chest.y + BODY.pelvis.y) / 2, 0.035);
  return g;
}

/** The trunk (head, neck, torso, pelvis, shoulder balls) as one geometry. */
function trunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    blob(BODY.headCenter, BODY.headRadius, 0.92, 1.08, 1),
    blob(BODY.neckBottom.clone().lerp(BODY.neckTop, 0.5), 0.06, 1, 1.4, 1),
    torso(),
    blob(BODY.pelvis, 0.15, 1.12, 0.8, 0.8),
    blob(BODY.shoulder[0], 0.06),
    blob(BODY.shoulder[1], 0.06),
  ];
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

/** One arm or leg: joint groups the animation turns. */
export type LimbRig = {
  /** Shoulder or hip. */
  root: THREE.Group;
  /** Elbow or knee. */
  mid: THREE.Group;
  /** Wrist or ankle. */
  end: THREE.Group;
};

export class AstralBody {
  /** Trunk and jointed limbs; the eyes are at its origin. */
  readonly group = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly arms: LimbRig[] = [];
  private readonly legs: LimbRig[] = [];

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uColor: { value: new THREE.Color("#8fe9ff") },
        uOpacity: { value: 0.45 },
        uGlow: { value: 1.2 },
        uTime: { value: 0 },
        uWaterColor: { value: new THREE.Color("#1a5a7a") },
        uWaterY: { value: -1e9 },
        uCamAbove: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      // Premultiplied "over" plus a little extra light: glows, but still
      // tints what is behind it rather than only brightening it.
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      side: THREE.FrontSide,
    });
    this.group.name = "player-v2-astral-body";
    this.addMesh(this.group, trunkGeometry());
    const len = (a: THREE.Vector3, b: THREE.Vector3) => a.distanceTo(b);
    for (let s = 0; s < 2; s++) {
      this.arms.push(
        this.limb(BODY.shoulder[s], [
          [len(BODY.shoulder[s], BODY.elbow[s]), 0.046],
          [len(BODY.elbow[s], BODY.hand[s]), 0.038],
        ]),
      );
      this.legs.push(
        this.limb(BODY.hip[s], [
          [len(BODY.hip[s], BODY.knee[s]), 0.07],
          [len(BODY.knee[s], BODY.ankle[s]), 0.05],
        ]),
      );
      // Hand and foot hang off the last joint.
      this.addMesh(this.arms[s].end, blob(new THREE.Vector3(0, -0.06, 0), 0.045, 0.7, 1.3, 1));
      const foot = new THREE.CapsuleGeometry(0.035, 0.15, 4, 8);
      foot.rotateX(Math.PI / 2);
      foot.translate(0, -0.03, -0.07);
      this.addMesh(this.legs[s].end, foot);
    }
  }

  private addMesh(parent: THREE.Object3D, g: THREE.BufferGeometry) {
    const m = new THREE.Mesh(g, this.material);
    m.renderOrder = 5;
    m.frustumCulled = false;
    parent.add(m);
    this.geometries.push(g);
  }

  /** Two segments down from `at`: root joint, mid joint, end joint. */
  private limb(at: THREE.Vector3, segs: [[number, number], [number, number]]): LimbRig {
    const root = new THREE.Group();
    root.position.copy(at);
    this.group.add(root);
    this.addMesh(root, segment(segs[0][0], segs[0][1]));
    const mid = new THREE.Group();
    mid.position.set(0, -segs[0][0], 0);
    root.add(mid);
    this.addMesh(mid, segment(segs[1][0], segs[1][1]));
    const end = new THREE.Group();
    end.position.set(0, -segs[1][0], 0);
    mid.add(end);
    return { root, mid, end };
  }

  /** Puts the limbs in `pose` (see animation.ts for the angle conventions). */
  applyPose(pose: BodyPose) {
    for (let s = 0; s < 2; s++) {
      // Index 0 is the left side (-x): abduction and twist mirror there.
      const m = s === 0 ? -1 : 1;
      const sh = pose.shoulder[s];
      this.arms[s].root.rotation.set(sh.x, sh.y * m, sh.z * m);
      this.arms[s].mid.rotation.set(pose.elbow[s], 0, 0);
      const hp = pose.hip[s];
      this.legs[s].root.rotation.set(hp.x, hp.y * m, hp.z * m);
      this.legs[s].mid.rotation.set(pose.knee[s], 0, 0);
      // Positive ankle = toes pointed (down).
      this.legs[s].end.rotation.set(-pose.ankle[s], 0, 0);
    }
  }

  update(time: number, color: string, opacity: number, glow: number) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uColor.value.set(color);
    u.uOpacity.value = Math.max(0, Math.min(1, opacity));
    u.uGlow.value = Math.max(0, glow);
    for (const c of this.group.children) if ((c as THREE.Mesh).isMesh) c.visible = opacity > 0.001;
    for (const r of [...this.arms, ...this.legs]) r.root.visible = opacity > 0.001;
  }

  /** Where the water surface is at the body, and which side the eye is on. */
  setWater(waterY: number, eyeAbove: boolean, waterColor: THREE.Color) {
    const u = this.material.uniforms;
    u.uWaterY.value = waterY;
    u.uCamAbove.value = eyeAbove ? 1 : 0;
    u.uWaterColor.value.copy(waterColor);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.material.dispose();
  }
}
