import * as THREE from "three";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import {
  footprintCoversCircle,
  footprintHitsCircle,
  pushDirection,
  pushDistance,
  type Footprint,
} from "./clearance";
import type { WhirlpoolClearSettings } from "./settings";

// VIRVELFRIZON: while the whirlpool is on, every scene object and decoration
// whose bounding box reaches inside its radius slides out of the way in xz,
// straight away from the whirlpool's center, just far enough that its box no
// longer touches the circle. When the whirlpool switches off (or this setting
// does) they slide back.
//
// The push is a runtime offset only: nothing is written to the decoration
// list or the scene's settings. Other code may rewrite an object's position
// at any time (DEKORATIONER re-applies its saved transform, a scene's BOB
// moves the model root), so each object remembers the position this runtime
// last wrote; when it finds something else there, that becomes the new base.

type Tracked = {
  // Local position this runtime last wrote.
  written: THREE.Vector3;
  // World xz offset currently baked into the position.
  applied: THREE.Vector2;
  // World xz offset being eased toward `target`.
  offset: THREE.Vector2;
  // Direction chosen when the push started, so it doesn't flip as the
  // object moves out.
  dir: [number, number] | null;
};

// Marker and helper nodes scenes carry for other features: never move them.
const SKIP_NAME = /(-hook|-indoors?|-stream|spawn|whirlpool)/i;
// Ease rate (1/s) of the slide out and back.
const EASE = 1.6;
const EPS = 1e-4;

const box = new THREE.Box3();
const inv = new THREE.Matrix4();
const a = new THREE.Vector3();
const b = new THREE.Vector3();

export class WhirlpoolClearRuntime implements AppRuntime<WhirlpoolClearSettings> {
  private readonly tracked = new Map<THREE.Object3D, Tracked>();

  shutdown() {
    this.restoreAll();
  }

  dispose() {
    this.restoreAll();
  }

  frame(frame: FrameContext, s: Readonly<WhirlpoolClearSettings>) {
    const wp = frame.whirlpool;
    const active = !!wp && wp.active && s.whirlpoolClearOn;
    if (!active && this.tracked.size === 0) return;

    const candidates = new Set<THREE.Object3D>();
    if (frame.model) collectSceneObjects(frame.model, candidates);
    // Decorations being placed stay where the gizmo puts them, or a drag
    // would save the pushed position.
    if (!frame.placingContent) {
      for (const root of frame.extraRoots) for (const c of root.children) candidates.add(c);
    }

    // Objects that left the scene or the candidate set go back home.
    for (const [obj, t] of this.tracked) {
      if (!candidates.has(obj)) {
        this.restore(obj, t);
        this.tracked.delete(obj);
      }
    }

    const k = Math.min(1, frame.dt * EASE);
    const r = active && wp ? Math.max(0, wp.radius + Math.max(0, s.whirlpoolClearMargin)) : 0;
    for (const obj of candidates) {
      let t = this.tracked.get(obj);
      if (t && !t.written.equals(obj.position)) {
        // Rewritten by its owner: our offset is gone, start from here.
        t.applied.set(0, 0);
      }

      let tx = 0;
      let tz = 0;
      if (active && wp && obj.visible) {
        const fp = baseFootprint(obj, t?.applied);
        if (fp && !footprintCoversCircle(fp, wp.x, wp.z, r)) {
          if (t?.dir || footprintHitsCircle(fp, wp.x, wp.z, r)) {
            const dir = t?.dir ?? pushDirection(fp, wp.x, wp.z);
            const d = pushDistance(fp, wp.x, wp.z, r, dir[0], dir[1]);
            tx = dir[0] * d;
            tz = dir[1] * d;
            if (d > 0) {
              if (!t) {
                t = newTracked(obj);
                this.tracked.set(obj, t);
              }
              t.dir = dir;
            } else if (t) {
              t.dir = null;
            }
          }
        }
      }
      if (!t) continue;

      t.offset.x += (tx - t.offset.x) * k;
      t.offset.y += (tz - t.offset.y) * k;
      if (tx === 0 && tz === 0 && Math.abs(t.offset.x) < 0.01 && Math.abs(t.offset.y) < 0.01) {
        t.offset.set(0, 0);
        this.apply(obj, t);
        this.tracked.delete(obj);
        continue;
      }
      this.apply(obj, t);
    }
  }

  // Moves the object by the change in world offset since the last write.
  private apply(obj: THREE.Object3D, t: Tracked) {
    const dx = t.offset.x - t.applied.x;
    const dz = t.offset.y - t.applied.y;
    if (Math.abs(dx) > EPS || Math.abs(dz) > EPS) {
      addWorldOffset(obj, dx, dz);
      t.applied.copy(t.offset);
    }
    t.written.copy(obj.position);
  }

  private restore(obj: THREE.Object3D, t: Tracked) {
    if (!t.written.equals(obj.position)) return; // owner already reset it
    if (Math.abs(t.applied.x) > EPS || Math.abs(t.applied.y) > EPS) {
      addWorldOffset(obj, -t.applied.x, -t.applied.y);
    }
  }

  private restoreAll() {
    for (const [obj, t] of this.tracked) this.restore(obj, t);
    this.tracked.clear();
  }
}

function newTracked(obj: THREE.Object3D): Tracked {
  return {
    written: obj.position.clone(),
    applied: new THREE.Vector2(),
    offset: new THREE.Vector2(),
    dir: null,
  };
}

// The scene's own objects: below any single-child wrappers (a glb often
// has one root node), each child is one object.
function collectSceneObjects(model: THREE.Object3D, out: Set<THREE.Object3D>) {
  let node = model;
  while (node.children.length === 1 && !(node.children[0] as THREE.Mesh).isMesh) {
    node = node.children[0];
  }
  for (const c of node.children) if (!SKIP_NAME.test(c.name)) out.add(c);
}

// World xz footprint of the object without the offset this runtime added.
function baseFootprint(obj: THREE.Object3D, applied?: THREE.Vector2): Footprint | null {
  obj.updateWorldMatrix(true, true);
  box.setFromObject(obj);
  if (box.isEmpty()) return null;
  const ox = applied?.x ?? 0;
  const oz = applied?.y ?? 0;
  return { minX: box.min.x - ox, maxX: box.max.x - ox, minZ: box.min.z - oz, maxZ: box.max.z - oz };
}

// Adds a world-space xz offset to an object's local position, whatever its
// parent's rotation and scale.
function addWorldOffset(obj: THREE.Object3D, dx: number, dz: number) {
  const parent = obj.parent;
  if (!parent) {
    obj.position.x += dx;
    obj.position.z += dz;
  } else {
    parent.updateWorldMatrix(true, false);
    inv.copy(parent.matrixWorld).invert();
    a.set(0, 0, 0).applyMatrix4(inv);
    b.set(dx, 0, dz).applyMatrix4(inv);
    obj.position.add(b.sub(a));
  }
  obj.updateMatrixWorld(true);
}
