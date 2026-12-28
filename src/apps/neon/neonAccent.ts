import * as THREE from "three";

// NEONACCENT: every material in a loaded scene whose name ends in "-neon"
// (case-insensitive; Blender's ".001"-style duplicate suffix is allowed
// after it, e.g. "sign-neon.002") takes the neon accent color both as its
// tint (material.color) and as its emission (material.emissive), with
// emissiveIntensity fixed at 1.00 — so a scene can mark its neon tubes and
// signs in the authoring tool and the player picks their color.

const NEON_MATERIAL_RE = /-neon(\.\d+)?$/i;

export function isNeonMaterialName(name: string | undefined | null): boolean {
  return !!name && NEON_MATERIAL_RE.test(name.trim());
}

type Tintable = THREE.Material & {
  color?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
};

/** Collects the distinct "-neon" materials under `root`. */
export function collectNeonMaterials(root: THREE.Object3D): THREE.Material[] {
  const found = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (isNeonMaterialName(m.name)) found.add(m);
  });
  return [...found];
}

/** Applies `color` as tint + emission (intensity 1.00) to every "-neon"
 *  material under `root`. Returns how many materials were recolored. */
export function applyNeonAccent(root: THREE.Object3D, color: string): number {
  const c = new THREE.Color(color);
  const mats = collectNeonMaterials(root);
  for (const m of mats as Tintable[]) {
    if (m.color) m.color.copy(c);
    if (m.emissive) {
      m.emissive.copy(c);
      m.emissiveIntensity = 1;
    }
    m.needsUpdate = true;
  }
  return mats.length;
}

// NEONGLÖD: a scene's own glowing materials — any material authored with an
// emission color (glTF emissiveFactor / emissiveTexture), such as the cyan
// platform strips and tower rings in Coordlux.glb — are its neon. They take
// the primary neon color as tint and emission. "-neon" materials are left to
// NEONACCENT above. The authored colors are kept in userData the first time a
// material is touched, so passing `null` puts the scene's own look back.

const GLOW_ORIGINAL_KEY = "neonGlowOriginal";

type GlowOriginal = { color: THREE.Color | null; emissive: THREE.Color };

function isGlowMaterial(m: THREE.Material): boolean {
  if (isNeonMaterialName(m.name)) return false;
  const t = m as Tintable & { emissiveMap?: THREE.Texture | null };
  if (!t.emissive) return false;
  const orig = m.userData[GLOW_ORIGINAL_KEY] as GlowOriginal | undefined;
  const e = orig ? orig.emissive : t.emissive;
  const lit = e.r + e.g + e.b > 0.01;
  return lit && ((t.emissiveIntensity ?? 1) > 0 || !!t.emissiveMap);
}

/** Collects the distinct glowing (emissive, non-"-neon") materials under `root`. */
export function collectGlowMaterials(root: THREE.Object3D): THREE.Material[] {
  const found = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (isGlowMaterial(m)) found.add(m);
  });
  return [...found];
}

/** Recolors every glowing material under `root` with `color` (tint +
 *  emission), or restores the authored colors when `color` is null.
 *  Returns how many materials were touched. */
export function applyNeonGlow(root: THREE.Object3D, color: string | null): number {
  const c = color ? new THREE.Color(color) : null;
  const mats = collectGlowMaterials(root);
  for (const m of mats) {
    const t = m as Tintable;
    let orig = m.userData[GLOW_ORIGINAL_KEY] as GlowOriginal | undefined;
    if (!orig) {
      orig = { color: t.color ? t.color.clone() : null, emissive: t.emissive!.clone() };
      m.userData[GLOW_ORIGINAL_KEY] = orig;
    }
    if (c) {
      if (t.color) t.color.copy(c);
      t.emissive!.copy(c);
    } else {
      if (t.color && orig.color) t.color.copy(orig.color);
      t.emissive!.copy(orig.emissive);
    }
  }
  return mats.length;
}
