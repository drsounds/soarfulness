import * as THREE from "three";
import { HAND_POINTS, type Hand, type HandRole } from "./types";

const BONES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]; // prettier-ignore

export const ROLE_COLORS: Record<HandRole, number> = { pitch: 0xff9a5c, volume: 0x9b7bff };

/** The tracked hands as glowing joints and bones, one color per antenna. */
export class HandsMesh {
  readonly group = new THREE.Group();
  private readonly joints: THREE.InstancedMesh;
  private readonly bones: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly rotation = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor() {
    const material = () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
    this.joints = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 8),
      material(),
      HAND_POINTS * 2,
    );
    this.bones = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 6, 1, true),
      material(),
      BONES.length * 2,
    );
    for (const m of [this.joints, this.bones]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
  }

  update(hands: readonly Hand[]) {
    let joint = 0;
    let bone = 0;
    for (const hand of hands.slice(0, 2)) {
      this.color.set(ROLE_COLORS[hand.role]);
      const palm = this.a.copy(hand.points[0]).distanceTo(hand.points[9]);
      const radius = palm * 0.045;
      this.rotation.identity();
      hand.points.forEach((p, i) => {
        const tip = i === 4 || i === 8;
        this.size.setScalar(radius * (tip ? 1.8 : 1.1));
        this.matrix.compose(this.a.copy(p), this.rotation, this.size);
        this.joints.setMatrixAt(joint, this.matrix);
        this.joints.setColorAt(joint++, this.color);
      });
      for (const [from, to] of BONES) {
        this.a.copy(hand.points[from]);
        this.b.copy(hand.points[to]).sub(this.a);
        const length = this.b.length() || 1e-6;
        this.rotation.setFromUnitVectors(this.up, this.b.divideScalar(length));
        this.a.addScaledVector(this.b, length / 2);
        this.size.set(radius * 0.5, length, radius * 0.5);
        this.matrix.compose(this.a, this.rotation, this.size);
        this.bones.setMatrixAt(bone, this.matrix);
        this.bones.setColorAt(bone++, this.color);
      }
    }
    this.joints.count = joint;
    this.bones.count = bone;
    for (const m of [this.joints, this.bones]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const m of [this.joints, this.bones]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
