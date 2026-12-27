import * as THREE from "three";
import { focalPixels } from "@/apps/theremin/handSpace";
import type { PictureFrame } from "@/apps/theremin/types";
import type { Landmark } from "./BodyReader";

const BONES: readonly (readonly [number, number])[] = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 31], [28, 32],
]; // prettier-ignore
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;
const WRISTS = new Set([15, 16]);
const SEEN = 0.4;
/** How far in front of the camera it is drawn, metres. Only its place in the picture matters. */
const DEPTH = 1;

/** The tracked body as glowing joints and bones, lying right over the one in the picture. */
export class BodyMesh {
  readonly group = new THREE.Group();
  private readonly joints: THREE.InstancedMesh;
  private readonly bones: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly rotation = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();

  constructor() {
    const material = (color: number) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
    this.joints = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 8),
      material(0xff9a5c),
      JOINTS.length,
    );
    this.bones = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 6, 1, true),
      material(0x9b7bff),
      BONES.length,
    );
    for (const m of [this.joints, this.bones]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
  }

  /** `gain` 0..1 lights it up with the sound. */
  glow(gain: number) {
    for (const m of [this.joints, this.bones])
      (m.material as THREE.MeshBasicMaterial).opacity = 0.35 + gain * 0.6;
  }

  update(points: readonly Landmark[] | null, view: PictureFrame | null) {
    let joint = 0;
    let bone = 0;
    if (points && view) {
      const { width, height } = view;
      const perPixel = DEPTH / focalPixels(width, height, view.fov);
      const place = (out: THREE.Vector3, p: Landmark) =>
        out.set(
          (p.x - 0.5) * width * perPixel * (view.mirrored ? -1 : 1),
          (0.5 - p.y) * height * perPixel,
          -DEPTH,
        );
      const seen = (i: number) => (points[i].visibility ?? 1) >= SEEN;
      const torso = place(this.a, points[11]).distanceTo(place(this.b, points[23]));
      const radius = Math.max(0.002, torso * 0.025);
      this.rotation.identity();
      for (const i of JOINTS) {
        if (!seen(i)) continue;
        this.size.setScalar(radius * (WRISTS.has(i) ? 2.2 : 1.3));
        this.matrix.compose(place(this.a, points[i]), this.rotation, this.size);
        this.joints.setMatrixAt(joint++, this.matrix);
      }
      for (const [from, to] of BONES) {
        if (!seen(from) || !seen(to)) continue;
        place(this.a, points[from]);
        place(this.b, points[to]).sub(this.a);
        const length = this.b.length() || 1e-6;
        this.rotation.setFromUnitVectors(this.up, this.b.divideScalar(length));
        this.a.addScaledVector(this.b, length / 2);
        this.size.set(radius * 0.5, length, radius * 0.5);
        this.matrix.compose(this.a, this.rotation, this.size);
        this.bones.setMatrixAt(bone++, this.matrix);
      }
    }
    this.joints.count = joint;
    this.bones.count = bone;
    this.joints.instanceMatrix.needsUpdate = this.bones.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of [this.joints, this.bones]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
