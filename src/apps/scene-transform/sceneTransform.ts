// SCENPLACERING: per-scene overrides of where a scene's model sits. A scene's
// manifest.json gives its position, rotation (degrees) and scale; an override
// replaces any of the three for that one scene, keyed by scene id (catalog
// scenes and imported "user:<uuid>" ones alike). Everything that reads the
// manifest's transform (the model itself, scene-relative spawn points) reads
// the result of withTransformOverride instead, so they all move together.

export type Vec3 = [number, number, number];

/** Only the parts the player changed; a missing part keeps the manifest's. */
export type SceneTransformOverride = {
  position?: Vec3;
  /** Degrees, XYZ Euler like the manifest. */
  rotation?: Vec3;
  scale?: Vec3;
};

export type SceneTransformOverrides = Record<string, SceneTransformOverride>;

/** The transform fields a scene manifest may carry. */
export type ManifestTransform = {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
};

/** A fully resolved transform (always three numbers per part). */
export type ResolvedSceneTransform = { position: Vec3; rotation: Vec3; scale: Vec3 };

export type SceneTransformPart = keyof ResolvedSceneTransform;
export const SCENE_TRANSFORM_PARTS: SceneTransformPart[] = ["position", "rotation", "scale"];

const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

function vec(v: unknown, fallback: number): Vec3 {
  const a = Array.isArray(v) ? v : [];
  return [num(a[0], fallback), num(a[1], fallback), num(a[2], fallback)];
}

/** The manifest's own transform, with its defaults filled in. */
export function manifestTransform(m: ManifestTransform | null | undefined): ResolvedSceneTransform {
  const s = m?.scale;
  return {
    position: vec(m?.position, 0),
    rotation: vec(m?.rotation, 0),
    scale: typeof s === "number" && Number.isFinite(s) ? [s, s, s] : vec(s, 1),
  };
}

/** The transform a scene ends up with: the manifest's, with the override's parts on top. */
export function resolveSceneTransform(
  m: ManifestTransform | null | undefined,
  o: SceneTransformOverride | null | undefined,
): ResolvedSceneTransform {
  const base = manifestTransform(m);
  return {
    position: o?.position ? [...o.position] : base.position,
    rotation: o?.rotation ? [...o.rotation] : base.rotation,
    scale: o?.scale ? [...o.scale] : base.scale,
  };
}

/**
 * The manifest with the override applied, for code that takes a whole
 * manifest (applyManifest, resolveSpawnLocations). No override → the same
 * object, untouched.
 */
export function withTransformOverride<M extends ManifestTransform>(
  m: M,
  o: SceneTransformOverride | null | undefined,
): M {
  if (!o || !hasOverride(o)) return m;
  const t = resolveSceneTransform(m, o);
  return { ...m, position: t.position, rotation: t.rotation, scale: t.scale };
}

export function hasOverride(o: SceneTransformOverride | null | undefined): boolean {
  return !!o && SCENE_TRANSFORM_PARTS.some((p) => o[p] !== undefined);
}

/**
 * Set one axis of one part. The other two axes of that part are filled from
 * the current resolved transform so the override always holds a whole vector.
 */
export function setOverrideAxis(
  current: ResolvedSceneTransform,
  o: SceneTransformOverride | null | undefined,
  part: SceneTransformPart,
  axis: 0 | 1 | 2,
  value: number,
): SceneTransformOverride {
  if (!Number.isFinite(value)) return { ...o };
  const v: Vec3 = [...current[part]];
  v[axis] = value;
  return { ...o, [part]: v };
}

/** Drop the override of one part (or of all of them with no part). */
export function clearOverride(
  o: SceneTransformOverride | null | undefined,
  part?: SceneTransformPart,
): SceneTransformOverride {
  if (!part) return {};
  const out = { ...o };
  delete out[part];
  return out;
}

/** Put a scene's override into the map, removing the entry when it is empty. */
export function putOverride(
  all: SceneTransformOverrides,
  sceneId: string,
  o: SceneTransformOverride,
): SceneTransformOverrides {
  const out = { ...all };
  if (hasOverride(o)) out[sceneId] = o;
  else delete out[sceneId];
  return out;
}

function sanitizeVec(v: unknown): Vec3 | undefined {
  if (!Array.isArray(v) || v.length !== 3) return undefined;
  if (!v.every((x) => typeof x === "number" && Number.isFinite(x))) return undefined;
  return [v[0], v[1], v[2]];
}

/** Whatever came from storage, a preset or a link, as a clean override map. */
export function sanitizeSceneTransformOverrides(raw: unknown): SceneTransformOverrides {
  const out: SceneTransformOverrides = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || !v || typeof v !== "object") continue;
    const src = v as Record<string, unknown>;
    const o: SceneTransformOverride = {};
    for (const p of SCENE_TRANSFORM_PARTS) {
      const vv = sanitizeVec(src[p]);
      if (vv) o[p] = vv;
    }
    if (hasOverride(o)) out[id] = o;
  }
  return out;
}

/** Only the current scene's override, for bath links. */
export function overridesForScene(
  all: SceneTransformOverrides,
  sceneId: string | null | undefined,
): SceneTransformOverrides {
  return sceneId && all[sceneId] ? { [sceneId]: all[sceneId] } : {};
}

/** A link's overrides laid over the visitor's own (the link's scenes win). */
export function mergeLinkedSceneTransforms(
  stored: unknown,
  linked: unknown,
): SceneTransformOverrides {
  return {
    ...sanitizeSceneTransformOverrides(stored),
    ...sanitizeSceneTransformOverrides(linked),
  };
}
