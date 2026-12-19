import type * as THREE from "three";

/**
 * Where the skybox's capture point is this frame (3D-BAKGRUND).
 *
 * The objects are built around it, so from it they look exactly like the
 * photo. `parallax` 1 keeps it at the scene center (the objects stay put
 * in the world and you can sail up to them), 0 keeps it on the camera (they
 * follow you like the skybox). Horizontally it never lags more than half
 * the object distance behind the camera, so you can't sail through them
 * and endless drift doesn't leave them behind. Vertically it stays at the
 * water (`eyeY`): climb and the objects sink below the horizon like real
 * ones would.
 */
export function backdropAnchor(
  camera: THREE.Vector3,
  eyeY: number,
  parallax: number,
  distance: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const p = Math.min(1, Math.max(0, parallax));
  let dx = camera.x * p;
  let dz = camera.z * p;
  const maxLag = distance * 0.5;
  const lag = Math.hypot(dx, dz);
  if (lag > maxLag) {
    dx *= maxLag / lag;
    dz *= maxLag / lag;
  }
  return out.set(camera.x - dx, eyeY, camera.z - dz);
}
