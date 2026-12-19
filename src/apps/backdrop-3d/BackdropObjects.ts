import * as THREE from "three";
import { BACKDROP_FRAGMENT, BACKDROP_VERTEX } from "./backdropShader";
import { fillCleanPlate, plateMask } from "./cleanPlate";
import { buildBackdropGeometry, type BackdropGeometryOptions } from "./objectGeometry";
import { detectSkyline, findObjects, type SkylineObject, type SkylineProfile } from "./skyline";

/** The env dome's uniforms this material shares (routes/index.tsx). */
export type EnvDomeUniforms = Record<string, THREE.IUniform>;

/** Profile resolution: columns across the full panorama (≈0.35° each). */
const PROFILE_WIDTH = 1024;
/** Largest clean plate we paint (wider skyboxes are scaled down). */
const PLATE_MAX_WIDTH = 4096;

type Analysis = {
  /** The (day) texture the skyline was found on. */
  tex: THREE.Texture;
  profile: SkylineProfile;
};

type Plate = { source: THREE.Texture; texture: THREE.CanvasTexture; key: string };

const idle = (fn: () => void) => {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: object) => number })
    .requestIdleCallback;
  if (ric) ric(fn, { timeout: 600 });
  else setTimeout(fn, 30);
};

/** Read a texture's image back as RGBA bytes at a given size. */
function readPixels(tex: THREE.Texture, w: number, h: number) {
  const img = tex.image as CanvasImageSource & { width: number; height: number };
  if (!img || !img.width || !img.height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, data: ctx.getImageData(0, 0, w, h) };
}

/**
 * The reconstructed objects of one skybox: finds them (once per texture, in
 * idle time), builds their geometry, paints the clean plates the dome shows
 * behind them, and draws them with the dome's own shading.
 */
export class BackdropObjects {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private analysis: Analysis | null = null;
  private analyzing: THREE.Texture | null = null;
  private objects: SkylineObject[] = [];
  private geoKey = "";
  private plates: Plate[] = [];
  private plating = new Set<string>();
  private disposed = false;

  constructor(scene: THREE.Scene) {
    this.uniforms = {
      uEnvTex: { value: null },
      uEnvTexNight: { value: null },
      uSunDisc: { value: 0 },
      uAnchor: { value: new THREE.Vector3() },
      uEdgeFade: { value: 0.05 },
      uSideFade: { value: 1 },
      uOpacity: { value: 1 },
      uDebug: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: BACKDROP_VERTEX,
      fragmentShader: BACKDROP_FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      // Written so the faces of one object hide each other, and so clouds
      // and puffs behind an object are hidden by it.
      depthWrite: true,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.group.visible = false;
    this.group.name = "backdrop-3d";
    scene.add(this.group);
  }

  /**
   * Share the env dome's uniforms (tint, day/night mix, rotations, sun tint,
   * snow, underwater), keeping this material's own textures, sun disc and
   * fade controls. The dome mutates `.value` on those objects each frame, so
   * both stay in step.
   */
  shareEnvUniforms(env: EnvDomeUniforms) {
    const own = new Set(["uEnvTex", "uEnvTexNight", "uSunDisc"]);
    for (const [k, u] of Object.entries(env)) if (!own.has(k)) this.uniforms[k] = u;
    this.mesh.material.uniformsNeedUpdate = true;
  }

  /** Objects found on the current skybox (0 while analysing or none). */
  get count() {
    return this.objects.length;
  }

  /** Start finding objects on `tex` in idle time, unless already done. */
  analyze(tex: THREE.Texture) {
    if (this.analysis?.tex === tex || this.analyzing === tex) return;
    this.analyzing = tex;
    idle(() => {
      if (this.disposed || this.analyzing !== tex) return;
      this.analyzing = null;
      const img = tex.image as { width?: number } | null;
      if (!img?.width) return;
      const px = readPixels(tex, PROFILE_WIDTH, PROFILE_WIDTH / 2);
      if (!px) return;
      const profile = detectSkyline(px.data.data, PROFILE_WIDTH, PROFILE_WIDTH / 2);
      this.disposePlates();
      this.analysis = { tex, profile };
      this.geoKey = "";
    });
  }

  /** Rebuild the geometry when the skyline or the shape settings change. */
  update(geo: BackdropGeometryOptions & { minElevation: number }) {
    if (!this.analysis) return;
    const key = JSON.stringify(geo);
    if (key === this.geoKey) return;
    this.geoKey = key;
    this.objects = findObjects(this.analysis.profile, { minElevation: geo.minElevation });
    const old = this.mesh.geometry;
    this.mesh.geometry = buildBackdropGeometry(this.objects, this.analysis.profile.width, geo);
    old.dispose();
    // The plates depend on which objects there are.
    this.disposePlates();
  }

  /**
   * The clean plate for a skybox texture (day or night): the same panorama
   * with sky painted in where the objects stand. Null until it's painted
   * (it's done in idle time) or when there are no objects to hide.
   */
  plateFor(source: THREE.Texture, rotDelta: number): THREE.Texture | null {
    if (!this.analysis || this.objects.length === 0) return null;
    const key = `${this.geoKey}|${rotDelta.toFixed(4)}`;
    const hit = this.plates.find((p) => p.source === source && p.key === key);
    if (hit) return hit.texture;
    const pend = `${source.uuid}|${key}`;
    if (this.plating.has(pend)) return null;
    this.plating.add(pend);
    const objects = this.objects;
    const profile = this.analysis.profile;
    idle(() => {
      this.plating.delete(pend);
      if (this.disposed || this.objects !== objects) return;
      const img = source.image as { width: number; height: number } | null;
      if (!img?.width) return;
      const w = Math.min(img.width, PLATE_MAX_WIDTH);
      const h = Math.round((img.height * w) / img.width);
      const px = readPixels(source, w, h);
      if (!px) return;
      const mask = plateMask(profile, objects);
      // A texture rotated further by rotDelta sees the same object at a
      // panorama position shifted the other way.
      fillCleanPlate(px.data.data, w, h, mask, -rotDelta / (Math.PI * 2));
      px.ctx.putImageData(px.data, 0, 0);
      const texture = new THREE.CanvasTexture(px.canvas);
      texture.mapping = source.mapping;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.colorSpace = source.colorSpace;
      texture.userData = { ...source.userData };
      this.plates = this.plates.filter((p) => {
        if (p.source !== source) return true;
        p.texture.dispose();
        return false;
      });
      this.plates.push({ source, texture, key });
    });
    return null;
  }

  /**
   * Place and show the objects for this frame.
   * `anchor` is the capture point in world space, `rotY` the day texture's
   * panorama rotation (envRotOf), `dayTex`/`nightTex` the textures they sample.
   */
  draw(
    visible: boolean,
    anchor: THREE.Vector3,
    rotY: number,
    dayTex: THREE.Texture | null,
    nightTex: THREE.Texture | null,
    fx: { edgeFade: number; sideFade: number; debug: boolean },
  ) {
    const show = visible && this.objects.length > 0 && dayTex !== null;
    this.group.visible = show;
    if (!show) return;
    this.group.position.copy(anchor);
    // panoUv rotates world directions by -rotY before sampling, so the
    // panorama's own frame is the world frame turned by +rotY.
    this.group.rotation.set(0, rotY, 0);
    this.uniforms.uAnchor.value.copy(anchor);
    this.uniforms.uEnvTex.value = dayTex;
    this.uniforms.uEnvTexNight.value = nightTex ?? dayTex;
    this.uniforms.uEdgeFade.value = (fx.edgeFade * Math.PI) / 180;
    this.uniforms.uSideFade.value = fx.sideFade;
    this.uniforms.uDebug.value = fx.debug ? 1 : 0;
  }

  hide() {
    this.group.visible = false;
  }

  private disposePlates() {
    for (const p of this.plates) p.texture.dispose();
    this.plates = [];
    this.plating.clear();
  }

  dispose() {
    this.disposed = true;
    this.disposePlates();
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
