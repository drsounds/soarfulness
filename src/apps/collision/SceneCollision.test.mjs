import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { SceneCollision } from "./SceneCollision.ts";
import { COLLISION_DEFAULTS, COLLISION_SETTING_KEYS } from "./settings.ts";
import { applyNodeVisibility } from "../../lib/gltfVisibility.ts";
import { collectIndoorAreas } from "../../lib/indoorAreas.ts";

function world() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  return { scene, root };
}

function wall(root, x = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  mesh.rotation.y = Math.PI / 2;
  mesh.position.x = x;
  root.add(mesh);
  return mesh;
}

function move(collision, x, y = 0, z = 0, enabled = true, debug = false) {
  const target = new THREE.Vector3(x, y, z);
  collision.move(target, enabled, debug);
  return target;
}

test("swept movement stops at both sides and slides along walls", () => {
  const { scene, root } = world();
  wall(root);
  const collision = new SceneCollision(root, scene);
  move(collision, -2);
  const hit = move(collision, 2, 0, 2);
  assert.ok(hit.x <= -0.299 && hit.z > 1.8);
  collision.reset();
  move(collision, 2);
  assert.ok(move(collision, -2).x >= 0.299);
  collision.dispose();
});

test("disabled collision, reset teleports, debug geometry and disposal", () => {
  const { scene, root } = world();
  wall(root);
  const collision = new SceneCollision(root, scene);
  move(collision, -2);
  assert.equal(move(collision, 2, 0, 0, false).x, 2);
  collision.reset();
  assert.equal(move(collision, 2).x, 2);
  move(collision, 2, 0, 0, false, true);
  const debug = scene.children.find((child) => child.isLineSegments);
  assert.ok(debug.visible);
  assert.ok(debug.geometry.drawRange.count > 0);
  collision.dispose();
  assert.ok(!scene.children.includes(debug));
});

test("scene transforms, hidden ancestors and bobbing translation", () => {
  const { scene, root } = world();
  root.position.set(3, 0, 0);
  root.scale.set(2, 1, 1);
  wall(root);
  const hidden = new THREE.Group();
  hidden.visible = false;
  root.add(hidden);
  wall(hidden, -1);
  const collision = new SceneCollision(root, scene);
  move(collision, -3);
  assert.ok(move(collision, 2).x > 1.9, "hidden wall must not block");
  assert.ok(move(collision, 5).x < 2.71, "transformed visible wall blocks");
  root.position.x += 2;
  collision.reset();
  move(collision, 3);
  assert.ok(move(collision, 7).x < 4.71, "translated wall follows root");
  collision.dispose();
});

test("fast movement is bounded rather than tunnelling", () => {
  const { scene, root } = world();
  wall(root, 10);
  const collision = new SceneCollision(root, scene);
  move(collision, 0);
  assert.ok(move(collision, 1000).x < 10);
  collision.dispose();
});

test("glTF visibility metadata and indoor markers do not become colliders", () => {
  const { scene, root } = world();
  const metadataHidden = wall(root, -1);
  const indoor = wall(root, 1);
  indoor.name = "room-indoors";
  applyNodeVisibility({
    scene: root,
    parser: {
      json: { nodes: [{ extensions: { KHR_node_visibility: { visible: false } } }] },
      associations: new Map([[metadataHidden, { nodes: 0 }]]),
    },
  });
  assert.equal(collectIndoorAreas(root).length, 1);
  const collision = new SceneCollision(root, scene);
  move(collision, -3);
  assert.equal(move(collision, 3).x, 3);
  collision.dispose();
});

test("degenerate triangles do not produce invalid positions", () => {
  const { scene, root } = world();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3),
  );
  root.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  const collision = new SceneCollision(root, scene);
  const result = move(collision, 0);
  assert.ok(result.toArray().every(Number.isFinite));
  collision.dispose();
});

test("collision settings default off and have stable preset keys", () => {
  assert.deepEqual(COLLISION_DEFAULTS, { collisionOn: false, collisionDebug: false });
  assert.deepEqual(COLLISION_SETTING_KEYS, ["collisionOn", "collisionDebug"]);
});
