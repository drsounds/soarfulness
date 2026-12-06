import * as THREE from "three";
import type { StreamZone, WhirlpoolZone } from "./StreamField";

/** What a scene's objects say about its water: found by name. */
export type FlowMarkers = {
  streams: FlowMarker<StreamZone>[];
  whirlpools: FlowMarker<WhirlpoolZone>[];
};

/** A marker object and the function that reads its current world zone. */
export type FlowMarker<Z> = {
  object: THREE.Object3D;
  /** Recomputes the zone from the object's current world matrix. */
  read(out: Z): Z;
};

const WHIRLPOOL_NAME = /whirlpool/i;
const STREAM_NAME = /stream/i;

/** Which kind of marker an object name stands for, if any. */
export function markerKind(name: string): "whirlpool" | "stream" | null {
  // "whirlpool" wins, so a name holding both words stays a whirlpool.
  if (WHIRLPOOL_NAME.test(name)) return "whirlpool";
  if (STREAM_NAME.test(name)) return "stream";
  return null;
}

const m = new THREE.Matrix4();
const box = new THREE.Box3();
const v = new THREE.Vector3();
const e = new THREE.Vector3();

/** Local-space bounds of a mesh, or a unit square for an empty. */
function localBox(o: THREE.Object3D): THREE.Box3 {
  const mesh = o as THREE.Mesh;
  if (mesh.isMesh && mesh.geometry) {
    mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) return mesh.geometry.boundingBox;
  }
  return new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
}

/**
 * Collects the scene's "stream" and "whirlpool" objects. A stream flows along
 * its local +X axis and covers its own local bounds; a whirlpool sits at the
 * middle of its bounds with the larger of its world width and depth as the
 * radius. The model's root is never a marker, only what is inside it.
 */
export function collectFlowMarkers(root: THREE.Object3D): FlowMarkers {
  const out: FlowMarkers = { streams: [], whirlpools: [] };
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (o === root || !o.name) return;
    const kind = markerKind(o.name);
    if (!kind) return;
    const local = localBox(o);
    if (kind === "stream") {
      out.streams.push({
        object: o,
        read(z) {
          o.updateWorldMatrix(true, false);
          m.copy(o.matrixWorld);
          local.getCenter(v).applyMatrix4(m);
          z.cx = v.x;
          z.cz = v.z;
          // Local +X in world x/z; an axis pointing straight up has no flow.
          e.setFromMatrixColumn(m, 0);
          const sx = e.length();
          const len = Math.hypot(e.x, e.z);
          if (len < 1e-6) {
            z.dirX = 0;
            z.dirZ = 0;
          } else {
            z.dirX = e.x / len;
            z.dirZ = e.z / len;
          }
          local.getSize(v);
          const sizeX = v.x;
          const sizeZ = v.z;
          e.setFromMatrixColumn(m, 2);
          z.halfLen = (sizeX * sx) / 2;
          z.halfWid = (sizeZ * e.length()) / 2;
          return z;
        },
      });
    } else {
      out.whirlpools.push({
        object: o,
        read(z) {
          o.updateWorldMatrix(true, false);
          box.copy(local).applyMatrix4(o.matrixWorld);
          box.getCenter(v);
          z.cx = v.x;
          z.cz = v.z;
          box.getSize(v);
          z.radius = Math.max(v.x, v.z) / 2;
          return z;
        },
      });
    }
  });
  return out;
}
