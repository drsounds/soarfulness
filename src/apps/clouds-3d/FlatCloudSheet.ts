import * as THREE from "three";
import { buildCenterDensePlane } from "@/lib/densePlane";

/**
 * MOLNLAGER's flat cloud sheet: a drifting fbm cloud deck at one altitude,
 * shaped by the layer's painted structure map and tinted with its colors.
 * Recenters on the camera every frame like the built-in decks, and fades
 * out toward the edge of the tile its map repeats over.
 */
export class FlatCloudSheet {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uTile: { value: 1 },
    uScroll: { value: new THREE.Vector2() },
    uNoiseScale: { value: 1 },
    uThreshold: { value: 0.5 },
    uMask: { value: null as THREE.Texture | null },
    uMaskOn: { value: 0 },
    uLitColor: { value: new THREE.Color(0xffffff) },
    uShadowColor: { value: new THREE.Color(0xd6dce6) },
    uShading: { value: 1 },
    uBrightness: { value: 1 },
    uOpacity: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uFromBelow: { value: 1 },
    uTurbidity: { value: 0 },
    uUnderwater: { value: 0 },
    uFogColor: { value: new THREE.Color(0x0a2a3a) },
  };
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  constructor(tileSize: number) {
    this.uniforms.uTile.value = tileSize;
    this.geo = buildCenterDensePlane(tileSize, 24, Math.max(1, tileSize / 4000));
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorld;
        varying float vDist;
        varying vec2 vLocal;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vLocal = position.xz;
          vec4 mv = viewMatrix * w;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTile;
        uniform vec2 uScroll;
        uniform float uNoiseScale;
        uniform float uThreshold;
        uniform sampler2D uMask;
        uniform float uMaskOn;
        uniform vec3 uLitColor;
        uniform vec3 uShadowColor;
        uniform float uShading;
        uniform float uBrightness;
        uniform float uOpacity;
        uniform vec3 uSunDir;
        uniform float uFromBelow;
        uniform float uTurbidity;
        uniform float uUnderwater;
        uniform vec3 uFogColor;
        varying vec3 vWorld;
        varying float vDist;
        varying vec2 vLocal;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
        float vnoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0,0.0));
          float c = hash(i + vec2(0.0,1.0));
          float d = hash(i + vec2(1.0,1.0));
          vec2 u = f*f*(3.0-2.0*f);
          return mix(a,b,u.x) + (c-a)*u.y*(1.0-u.x) + (d-b)*u.x*u.y;
        }
        float fbm(vec2 p){
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 5; i++) { v += a * vnoise(p); p *= 2.02; a *= 0.5; }
          return v;
        }
        void main() {
          // Same frame as the puffs: the map's tile drifts with uScroll.
          vec2 p = vWorld.xz - uScroll;
          float m = uMaskOn > 0.5 ? texture2D(uMask, p / uTile + 0.5).r : 1.0;
          if (m < 0.01) discard;
          float n = fbm(p / uNoiseScale);
          float d = smoothstep(uThreshold, uThreshold + 0.28, n) * m;
          float edge = 1.0 - smoothstep(0.3 * uTile, 0.5 * uTile, length(vLocal));
          float alpha = d * uOpacity * edge * 0.92;
          if (alpha < 0.004) discard;
          float day = clamp(uSunDir.y * 3.0 + 0.6, 0.35, 1.0);
          // Seen from below, thick parts block the sun and read darker; from
          // above they are the brightest, sunlit tops.
          float lit = mix(1.0 - 0.6 * d, 0.55 + 0.45 * d, 1.0 - uFromBelow);
          vec3 col = mix(uShadowColor, uLitColor, mix(1.0, lit, uShading)) * day * uBrightness;
          float density = uTurbidity * (0.0012 + 0.006 * uUnderwater);
          col = mix(col, uFogColor, clamp(1.0 - exp(-vDist * density), 0.0, 0.92));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = -1;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
