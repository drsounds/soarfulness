import * as THREE from "three";
import { BODY } from "./skeleton";

// FLYTBÄLTE: an aqua-jogging style float belt wrapped around the bathing
// suit's waist: a thick foam ring in blocks, a webbing strap and a buckle
// at the front. In the water it is what the waves lift (see bodyPhysics.ts
// eyeAboveWaterWithBelt); take it off and the body has only its own
// buoyancy.

const BLOCKS = 10;

export class FloatBelt {
  readonly root = new THREE.Group();
  private readonly foam: THREE.MeshStandardMaterial;
  private readonly webbing: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.root.name = "player-v2-belt";
    this.foam = new THREE.MeshStandardMaterial({ color: "#ffc21a", roughness: 0.85 });
    this.webbing = new THREE.MeshStandardMaterial({ color: "#1b1b20", roughness: 0.7 });
    const wx = BODY.waistRadius.x + 0.012;
    const wz = BODY.waistRadius.z + 0.012;
    const y = BODY.waist.y;
    const cz = BODY.waist.z;

    // Foam blocks: rounded profile swept around the waist, with small gaps
    // between blocks so it reads as a segmented aqua-jogging belt.
    const prof: THREE.Vector2[] = [];
    const thick = 0.07;
    const half = 0.095;
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      prof.push(new THREE.Vector2(1 + (Math.cos(a) * thick) / wx, Math.sin(a) * half));
    }
    prof.unshift(new THREE.Vector2(1, -half));
    prof.push(new THREE.Vector2(1, half));
    const seg = (Math.PI * 2) / BLOCKS;
    for (let i = 0; i < BLOCKS; i++) {
      // Leave the front block out: that's where the buckle closes.
      if (i === 0) continue;
      const g = new THREE.LatheGeometry(prof, 6, i * seg - seg / 2 + 0.03, seg - 0.06);
      g.applyMatrix4(new THREE.Matrix4().makeScale(wx, 1, wz));
      // Lathe phi 0 is +z; turn so block 0 sits at the front (-z).
      g.rotateY(Math.PI);
      g.translate(0, y, cz);
      this.geometries.push(g);
      const m = new THREE.Mesh(g, this.foam);
      m.renderOrder = 4;
      this.root.add(m);
    }
    // Strap all the way round.
    const strap = new THREE.CylinderGeometry(1, 1, 0.04, 40, 1, true);
    strap.applyMatrix4(new THREE.Matrix4().makeScale(wx + 0.004, 1, wz + 0.004));
    strap.translate(0, y, cz);
    this.geometries.push(strap);
    const strapMesh = new THREE.Mesh(strap, this.webbing);
    strapMesh.renderOrder = 4;
    this.root.add(strapMesh);
    // Buckle at the front.
    const buckle = new THREE.BoxGeometry(0.07, 0.05, 0.02);
    buckle.translate(0, y, cz - wz - 0.012);
    this.geometries.push(buckle);
    const buckleMesh = new THREE.Mesh(buckle, this.webbing);
    buckleMesh.renderOrder = 4;
    this.root.add(buckleMesh);
  }

  update(color: string) {
    this.foam.color.set(color);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    this.foam.dispose();
    this.webbing.dispose();
  }
}
