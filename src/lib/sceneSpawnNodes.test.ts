import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { collectSpawnNodes, isSpawnNodeName, mergeSpawnLocations } from "./sceneSpawnNodes";

describe("scene spawn nodes", () => {
  test("recognises spawn/start node names", () => {
    for (const n of [
      "Spawn",
      "spawn",
      "Spawn.001",
      "Spawn001",
      "SpawnPoint",
      "Spawn_Point",
      "Start",
      "StartPoint",
      "Starting Point",
      "PlayerStart",
      "Spawn Beach",
    ])
      expect(isSpawnNodeName(n)).toBe(true);
    for (const n of ["Spawner", "Startbutton", "Restart", "Start-hook", "Coordlux", ""])
      expect(isSpawnNodeName(n)).toBe(false);
  });

  test("returns world position of a nested spawn node after the model is placed", () => {
    // Like Coordlux.glb: Spawn under a "Coordlux" parent, model moved by the manifest.
    const model = new THREE.Group();
    const parent = new THREE.Group();
    parent.name = "Coordlux";
    const spawn = new THREE.Object3D();
    spawn.name = "Spawn";
    spawn.userData.name = "Spawn";
    spawn.position.set(-144, 68, -244);
    parent.add(spawn);
    model.add(parent);
    model.position.set(0, -91, 0);
    model.scale.setScalar(2);
    const [p] = collectSpawnNodes(model);
    expect(p.id).toBe("spawn");
    expect(p.name).toBe("Spawn");
    expect(p.x).toBeCloseTo(-288);
    expect(p.y).toBeCloseTo(45);
    expect(p.z).toBeCloseTo(-488);
    expect(p.yaw).toBeCloseTo(0);
  });

  test("yaw follows the node's and model's rotation", () => {
    const model = new THREE.Group();
    model.rotation.y = Math.PI;
    const spawn = new THREE.Object3D();
    spawn.name = "Start";
    spawn.rotation.y = Math.PI / 2;
    model.add(spawn);
    const [p] = collectSpawnNodes(model);
    expect(Math.abs(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)))).toBeCloseTo(Math.PI / 2);
    expect(p.yaw).toBeCloseTo(-Math.PI / 2);
  });

  test("uses the original glTF name and dedupes ids", () => {
    const model = new THREE.Group();
    const a = new THREE.Object3D();
    a.name = "Spawn001";
    a.userData.name = "Spawn.001";
    const b = new THREE.Object3D();
    b.name = "Spawn";
    model.add(a, b);
    const ids = collectSpawnNodes(model).map((p) => p.id);
    expect(ids).toEqual(["spawn", "spawn-2"]);
  });

  test("merges nodes ahead of manifest locations", () => {
    const node = { id: "spawn", name: "Spawn", x: 1, y: 2, z: 3, yaw: 0 };
    const origin = { id: "spawn", name: "Spawn", x: 30, y: 0, z: 0, yaw: 0 };
    const beach = { id: "beach", name: "Beach", x: 5, y: 0, z: 5, yaw: 0 };
    expect(mergeSpawnLocations([], [origin], false)).toEqual([origin]);
    expect(mergeSpawnLocations([node], [origin], false)).toEqual([node]);
    expect(mergeSpawnLocations([node], [origin, beach], true)).toEqual([node, beach]);
  });
});
