import * as THREE from "three";

/** One named player start point in world space (same shape as routes' SpawnLocation). */
export type SceneSpawnPoint = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
};

// Node names that mark a player start point in a scene's .glb: "Spawn",
// "SpawnPoint", "Spawn_Point", "Start", "StartPoint", "Starting Point",
// "PlayerStart", optionally followed by a label ("Spawn Beach", "Start-2")
// and Blender's duplicate suffix (".001", which three.js turns into "001").
const SPAWN_NODE_RE =
  /^(?:player[\s_-]*)?(?:spawn|start(?:ing)?)(?:[\s_-]*point)?(?:\d+)?(?:[\s_:-]+(.+))?$/i;

/** The original glTF name of a node (GLTFLoader sanitizes Object3D.name). */
function nodeName(o: THREE.Object3D): string {
  const raw = (o.userData as { name?: unknown })?.name;
  return (typeof raw === "string" && raw.trim()) || o.name || "";
}

export function isSpawnNodeName(name: string): boolean {
  const base = name.trim().replace(/\.\d+$/, "");
  if (!base || /-hook$/i.test(base)) return false;
  return SPAWN_NODE_RE.test(base);
}

/**
 * Spawn/start nodes of a loaded scene model, in world space. Call after the
 * model has been placed (applyManifest) — world matrices are refreshed here.
 * yaw follows yawRef's convention (0 looks down world -z) and comes from the
 * node's own -z axis, like a glTF camera; an unrotated node faces the same
 * way as the model.
 */
export function collectSpawnNodes(model: THREE.Object3D): SceneSpawnPoint[] {
  model.updateMatrixWorld(true);
  const out: SceneSpawnPoint[] = [];
  const used = new Set<string>();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  model.traverse((o) => {
    if (o === model) return;
    const name = nodeName(o)
      .replace(/\.\d+$/, "")
      .trim();
    if (!isSpawnNodeName(name)) return;
    o.matrixWorld.decompose(pos, quat, scl);
    fwd.set(0, 0, -1).applyQuaternion(quat);
    const yaw = Math.hypot(fwd.x, fwd.z) > 1e-6 ? Math.atan2(-fwd.x, -fwd.z) : 0;
    const base = name.toLowerCase().replace(/[\s_]+/g, "-") || "spawn";
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    out.push({ id, name, x: pos.x, y: pos.y, z: pos.z, yaw });
  });
  return out;
}

/**
 * The scene's spawn list once its model has loaded: the .glb's spawn nodes
 * come first (so the respawn button's default goes to the one authored in the
 * model), then any manifest locations whose id isn't taken. When the manifest
 * listed no locations, its model-origin fallback is dropped in favour of the
 * nodes. No spawn nodes → the manifest's list unchanged.
 */
export function mergeSpawnLocations<T extends SceneSpawnPoint>(
  nodes: T[],
  fromManifest: T[],
  manifestListsLocations: boolean,
): T[] {
  if (nodes.length === 0) return fromManifest;
  if (!manifestListsLocations) return nodes;
  const ids = new Set(nodes.map((n) => n.id));
  return [...nodes, ...fromManifest.filter((l) => !ids.has(l.id))];
}
