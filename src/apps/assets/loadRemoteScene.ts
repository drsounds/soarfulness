// Loads a level of ASSETS (see remoteAssets.ts) from wherever its files are.
// Placing it is up to the caller, as for the built-in scenes.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { applyNodeVisibility } from "@/lib/gltfVisibility";
import type { RemoteScene } from "@/lib/appCatalog";

export async function loadRemoteScene(remote: RemoteScene): Promise<THREE.Object3D> {
  if (remote.format === "GLB") {
    const gltf = await new GLTFLoader().loadAsync(remote.url);
    applyNodeVisibility(gltf);
    return gltf.scene;
  }

  const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
  const [model, map] = await Promise.all([
    new OBJLoader().loadAsync(remote.url),
    // A missing texture leaves the level untextured rather than not there.
    remote.textureUrl
      ? new THREE.TextureLoader().loadAsync(remote.textureUrl).catch(() => null)
      : null,
  ]);
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 1 });
    model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const old of [mesh.material].flat()) old.dispose();
      mesh.material = material;
    });
  }
  return model;
}
