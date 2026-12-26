import * as THREE from "three";
import type { CameraFeed } from "./CameraFeed";

/** Half the width of the person's edge, in mask confidence, at softness 0 and 1. */
const EDGE = [0.03, 0.45] as const;

/** The camera picture, covering the view: see-through, and without the room when there is a mask. */
export class CameraLayer {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private texture: THREE.VideoTexture | null = null;

  constructor() {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uVideo: { value: null },
        uMask: { value: null },
        uMasked: { value: false },
        uOpacity: { value: 1 },
        uEdge: { value: 0.2 },
        uRepeat: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `
        uniform vec2 uRepeat;
        varying vec2 vUv;
        void main() {
          vUv = 0.5 + position.xy * 0.5 * uRepeat;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      // The picture goes from the video to the screen as it is, so no color conversion.
      fragmentShader: /* glsl */ `
        uniform sampler2D uVideo;
        uniform sampler2D uMask;
        uniform bool uMasked;
        uniform float uOpacity;
        uniform float uEdge;
        varying vec2 vUv;
        void main() {
          float alpha = uOpacity;
          if (uMasked) {
            float person = texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).r;
            alpha *= smoothstep(0.5 - uEdge, 0.5 + uEdge, person);
          }
          gl_FragColor = vec4(texture2D(uVideo, vUv).rgb, alpha);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
  }

  setFeed(feed: CameraFeed | null) {
    this.texture?.dispose();
    this.texture = feed ? new THREE.VideoTexture(feed.video) : null;
    this.mesh.material.uniforms.uVideo.value = this.texture;
    this.mesh.visible = false;
  }

  /** `mask` null shows the whole picture. */
  update(opacity: number, mask: THREE.Texture | null, softness: number) {
    const u = this.mesh.material.uniforms;
    u.uOpacity.value = opacity;
    u.uMasked.value = !!mask;
    u.uMask.value = mask;
    u.uEdge.value = EDGE[0] + (EDGE[1] - EDGE[0]) * softness;
    this.mesh.visible = !!this.texture && opacity > 0;
  }

  hide() {
    this.mesh.visible = false;
  }

  /** Crops the picture to cover the view (object-fit: cover). */
  fit(videoAspect: number, viewAspect: number, mirrored: boolean) {
    this.mesh.material.uniforms.uRepeat.value.set(
      Math.min(1, viewAspect / videoAspect) * (mirrored ? -1 : 1),
      Math.min(1, videoAspect / viewAspect),
    );
  }

  dispose() {
    this.texture?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
