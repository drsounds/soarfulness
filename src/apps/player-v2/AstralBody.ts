import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BODY } from "./skeleton";

// The v2 player's body: a transparent, glowing astral figure. One merged
// mesh (head, neck, torso, arms, legs) drawn with a fresnel rim glow,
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

const _up = new THREE.Vector3(0, 1, 0);

/** A capsule from a to b with radius r. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 12);
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir);
  const m = new THREE.Matrix4().compose(
    a.clone().add(b).multiplyScalar(0.5),
    q,
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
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

export function buildAstralGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    blob(BODY.headCenter, BODY.headRadius, 0.92, 1.08, 1),
    limb(BODY.neckBottom, BODY.neckTop, 0.055),
    torso(),
    blob(BODY.pelvis, 0.15, 1.12, 0.8, 0.8),
  ];
  for (let s = 0; s < 2; s++) {
    parts.push(
      blob(BODY.shoulder[s], 0.06),
      limb(BODY.shoulder[s], BODY.elbow[s], 0.046),
      limb(BODY.elbow[s], BODY.hand[s], 0.038),
      blob(BODY.hand[s], 0.045, 0.7, 1.3, 1),
      limb(BODY.hip[s], BODY.knee[s], 0.07),
      limb(BODY.knee[s], BODY.ankle[s], 0.05),
      limb(BODY.ankle[s], BODY.toe[s], 0.035),
    );
  }
  // CapsuleGeometry and SphereGeometry are both indexed with position,
  // normal and uv, so they merge as they are.
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

export class AstralBody {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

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
    this.mesh = new THREE.Mesh(buildAstralGeometry(), this.material);
    this.mesh.name = "player-v2-astral-body";
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
  }

  update(time: number, color: string, opacity: number, glow: number) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uColor.value.set(color);
    u.uOpacity.value = Math.max(0, Math.min(1, opacity));
    u.uGlow.value = Math.max(0, glow);
    this.mesh.visible = opacity > 0.001;
  }

  /** Where the water surface is at the body, and which side the eye is on. */
  setWater(waterY: number, eyeAbove: boolean, waterColor: THREE.Color) {
    const u = this.material.uniforms;
    u.uWaterY.value = waterY;
    u.uCamAbove.value = eyeAbove ? 1 : 0;
    u.uWaterColor.value.copy(waterColor);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
