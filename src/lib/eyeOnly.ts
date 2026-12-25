import type * as THREE from "three";

/**
 * First-person overlays (HUVA hood layers, the float suit) are drawn as
 * screen-filling quads or eye-locked meshes in the shared scene. They belong
 * to the main eye view only, so extra views of the same scene (KAMERAVYER
 * windows) hide them for their render with withEyeOnlyHidden().
 */
const eyeOnly = new Set<THREE.Object3D>();

/** Marks an object as drawn in the main eye view only. */
export function markEyeOnly(obj: THREE.Object3D): void {
  eyeOnly.add(obj);
}

/** Forgets an object (call when it is disposed). */
export function unmarkEyeOnly(obj: THREE.Object3D): void {
  eyeOnly.delete(obj);
}

/** True when the object was marked with markEyeOnly(). */
export function isEyeOnly(obj: THREE.Object3D): boolean {
  return eyeOnly.has(obj);
}

/**
 * Runs `draw` with every visible eye-only object hidden, then shows them
 * again (also when `draw` throws).
 */
export function withEyeOnlyHidden<T>(draw: () => T): T {
  const hidden: THREE.Object3D[] = [];
  for (const o of eyeOnly) {
    if (o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  }
  try {
    return draw();
  } finally {
    for (const o of hidden) o.visible = true;
  }
}
