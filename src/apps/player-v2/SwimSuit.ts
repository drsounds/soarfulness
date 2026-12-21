import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BODY } from "./skeleton";
import { makeSuitPatternTexture } from "./suitPattern";
import type { PlayerV2SuitPattern } from "./settings";

// The v2 player's bathing suit: the 3D "Bathing Suit.glb" from the suit
// asset app (public/apps/suit), fitted around the astral body's torso. It
// is what the rest of the gear hangs on: the float belt is wrapped around
// it, and the swing harness clips to its two shoulder straps. Its color
// and printed pattern are the user's.
//
// Until the model has loaded (or if it can't be), a simple stand-in suit
// shaped from the torso is shown so the player is never naked of gear.

export const SUIT_MODEL_URL = `/apps/suit/${encodeURIComponent("Bathing Suit.glb")}`;

export class SwimSuit {
  readonly root = new THREE.Group();
  private readonly material: THREE.MeshPhysicalMaterial;
  private readonly standIn: THREE.Mesh;
  private model: THREE.Object3D | null = null;
  private patternKey = "";
  private disposed = false;

  constructor() {
    this.root.name = "player-v2-suit";
    this.material = new THREE.MeshPhysicalMaterial({
      color: "#1d4fd8",
      roughness: 0.42,
      metalness: 0.05,
      clearcoat: 0.6,
      clearcoatRoughness: 0.3,
      sheen: 0.3,
      side: THREE.DoubleSide,
    });
    this.standIn = new THREE.Mesh(standInGeometry(), this.material);
    this.standIn.renderOrder = 4;
    this.root.add(this.standIn);
    this.load();
  }

  private load() {
    new GLTFLoader().load(
      SUIT_MODEL_URL,
      (gltf) => {
        if (this.disposed) return;
        const model = gltf.scene;
        model.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const old = m.material as THREE.Material | THREE.Material[];
          for (const mat of Array.isArray(old) ? old : [old]) mat.dispose();
          m.material = this.material;
          wrapUvs(m.geometry);
          m.renderOrder = 4;
          m.frustumCulled = false;
        });
        fitInto(model, BODY.suitBox);
        this.model = model;
        this.root.add(model);
        this.standIn.visible = false;
      },
      undefined,
      () => {
        // Keep the stand-in.
      },
    );
  }

  update(color: string, pattern: PlayerV2SuitPattern, patternColor: string, repeat: number) {
    const key = `${color}|${pattern}|${patternColor}|${repeat}`;
    if (key === this.patternKey) return;
    this.patternKey = key;
    this.material.map?.dispose();
    this.material.map = makeSuitPatternTexture(pattern, color, patternColor, repeat);
    // The map carries both colors; without one the material color is the suit's.
    this.material.color.set(this.material.map ? "#ffffff" : color);
    this.material.needsUpdate = true;
  }

  /** True once the real suit model is in place. */
  get loaded(): boolean {
    return this.model !== null;
  }

  dispose() {
    this.disposed = true;
    this.standIn.geometry.dispose();
    this.model?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.material.map?.dispose();
    this.material.dispose();
  }
}

/**
 * Scales and moves `obj` so its bounds fill `box`. The model faces glTF's
 * +z; the body faces -z, so it is turned round first.
 */
function fitInto(obj: THREE.Object3D, box: THREE.Box3) {
  obj.rotation.set(0, Math.PI, 0);
  obj.position.set(0, 0, 0);
  obj.scale.set(1, 1, 1);
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  const size = b.getSize(new THREE.Vector3());
  const want = box.getSize(new THREE.Vector3());
  obj.scale.set(
    want.x / Math.max(1e-6, size.x),
    want.y / Math.max(1e-6, size.y),
    want.z / Math.max(1e-6, size.z),
  );
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c = b2.getCenter(new THREE.Vector3());
  const target = box.getCenter(new THREE.Vector3());
  obj.position.add(target.sub(c));
}

/**
 * Cylindrical UVs round the suit (u = angle, v = height), so the printed
 * pattern runs evenly round the body whatever UV map the model came with.
 */
function wrapUvs(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position");
  if (!pos) return;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;
  const h = Math.max(1e-6, bb.max.y - bb.min.y);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = Math.atan2(pos.getX(i) - cx, pos.getZ(i) - cz) / (Math.PI * 2) + 0.5;
    uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / h;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** The stand-in: a one-piece shape around the torso, shoulders to crotch. */
function standInGeometry(): THREE.BufferGeometry {
  const b = BODY.suitBox;
  const h = b.max.y - b.min.y;
  // Lathe profile, bottom to top: crotch, hips, waist, chest, shoulders.
  const prof = [
    [0.02, 0],
    [0.15, 0.08],
    [0.165, 0.25],
    [0.155, 0.45],
    [0.17, 0.72],
    [0.15, 0.92],
    [0.08, 1],
  ].map(([r, y]) => new THREE.Vector2(r, y * h));
  const g = new THREE.LatheGeometry(prof, 28);
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.08, 1, 0.78));
  g.translate(0, b.min.y, (b.min.z + b.max.z) / 2);
  return g;
}
