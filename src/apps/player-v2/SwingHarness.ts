import * as THREE from "three";
import { BODY } from "./skeleton";

// SELE: the swing harness. Two webbing straps clip onto the bathing suit's
// shoulder straps, rise past the head to a spreader bar, meet at a top
// ring, and a rope runs from there up toward the swing's pivot. The body
// hangs in the suit and the suit hangs in the harness. Only shown in the
// swinging modes.

const SPREAD_Y = BODY.headCenter.y + 0.33;
const RING_Y = SPREAD_Y + 0.22;
const SPREAD_X = 0.24;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();

/** Positions/rotates a unit-height cylinder to run from a to b. */
function span(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const len = a.distanceTo(b);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, _d.copy(b).sub(a).normalize());
  m.scale.set(1, Math.max(1e-4, len), 1);
}

export class SwingHarness {
  readonly root = new THREE.Group();
  private readonly webbing: THREE.MeshStandardMaterial;
  private readonly metal: THREE.MeshStandardMaterial;
  private readonly rope: THREE.Mesh;
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.root.name = "player-v2-harness";
    this.webbing = new THREE.MeshStandardMaterial({ color: "#26262b", roughness: 0.75 });
    this.metal = new THREE.MeshStandardMaterial({
      color: "#c9ccd2",
      roughness: 0.3,
      metalness: 0.9,
    });
    const strapGeo = new THREE.BoxGeometry(0.035, 1, 0.006);
    const lineGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 8);
    const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 8);
    const clipGeo = new THREE.TorusGeometry(0.022, 0.006, 6, 14);
    const ringGeo = new THREE.TorusGeometry(0.04, 0.008, 8, 20);
    const barGeo = new THREE.CylinderGeometry(0.014, 0.014, SPREAD_X * 2 + 0.04, 10);
    this.geometries.push(strapGeo, lineGeo, ropeGeo, clipGeo, ringGeo, barGeo);

    const ring = new THREE.Vector3(0, RING_Y, BODY.headCenter.z);
    for (let s = 0; s < 2; s++) {
      const clip = BODY.strapClip[s];
      const end = new THREE.Vector3(s === 0 ? -SPREAD_X : SPREAD_X, SPREAD_Y, BODY.headCenter.z);
      const strap = new THREE.Mesh(strapGeo, this.webbing);
      span(strap, clip, end);
      const c = new THREE.Mesh(clipGeo, this.metal);
      c.position.copy(clip);
      c.rotation.y = Math.PI / 2;
      const line = new THREE.Mesh(lineGeo, this.webbing);
      span(line, end, ring);
      this.root.add(strap, c, line);
    }
    const bar = new THREE.Mesh(barGeo, this.metal);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, SPREAD_Y, BODY.headCenter.z);
    const top = new THREE.Mesh(ringGeo, this.metal);
    top.position.copy(ring);
    this.rope = new THREE.Mesh(ropeGeo, this.webbing);
    this.rope.frustumCulled = false;
    this.root.add(bar, top, this.rope);
    this.root.traverse((o) => {
      o.renderOrder = 4;
    });
    this.setRope(40);
  }

  /** The rope from the top ring straight up (body frame) for `length` metres. */
  setRope(length: number) {
    const len = Math.max(0.1, Math.min(400, Number.isFinite(length) ? length : 40));
    _a.set(0, RING_Y, BODY.headCenter.z);
    _b.set(0, RING_Y + len, BODY.headCenter.z);
    span(this.rope, _a, _b);
  }

  update(color: string) {
    this.webbing.color.set(color);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.webbing.dispose();
    this.metal.dispose();
  }
}
