// KARTA: draws the scene from straight above into an image, and finds the
// height of the top surface at a spot (for the "land on top" height mode).
//
// The map is rendered with the app's own renderer and scene: everything but
// the scene model, the decorations and the lights is hidden for one render
// into an off-screen target, then restored. Reusing the live scene keeps the
// materials' shader programs as they are (a separate scene with other lights
// or fog would make three.js compile new ones, a long stall on a phone), and
// the map shows the scene as it is placed right now (SCENPLACERING,
// decorations). The image is then leveled in JS so a night scene still reads.

import * as THREE from "three";
import { mapImageSize, type MapFrame } from "./mapFrame";

/** The scene model's world bounds on x/z (null when there is nothing to draw). */
export function sceneBoundsXZ(
  objects: (THREE.Object3D | null | undefined)[],
): { minX: number; minZ: number; maxX: number; maxZ: number; minY: number; maxY: number } | null {
  const box = new THREE.Box3();
  const one = new THREE.Box3();
  for (const o of objects) {
    if (!o) continue;
    o.updateMatrixWorld(true);
    one.setFromObject(o);
    if (!one.isEmpty()) box.union(one);
  }
  if (box.isEmpty()) return null;
  const ok = [box.min.x, box.min.z, box.max.x, box.max.z].every(Number.isFinite);
  if (!ok) return null;
  return {
    minX: box.min.x,
    minZ: box.min.z,
    maxX: box.max.x,
    maxZ: box.max.z,
    minY: box.min.y,
    maxY: box.max.y,
  };
}

// Linear → sRGB byte table (the off-screen target is linear; three.js only
// encodes to sRGB when drawing to the canvas).
const SRGB_LUT = (() => {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    lut[i] = Math.round(s * 255);
  }
  return lut;
})();

/** Color of map areas with no scene (open water). */
export const MAP_WATER_RGB: [number, number, number] = [18, 58, 84];

/**
 * Render the map image for `frame` as a data URL (JPEG), or null when WebGL
 * reading fails. `keep` are the objects drawn (scene model, decorations);
 * every other non-light child of `scene` is hidden for the one render.
 */
export function renderTopDown(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  keep: THREE.Object3D[],
  frame: MapFrame,
  heights: { minY: number; maxY: number },
  maxSide = 1024,
): string | null {
  const { w, h } = mapImageSize(frame, maxSide);
  const cx = frame.minX + frame.width / 2;
  const cz = frame.minZ + frame.height / 2;
  const top = Math.max(heights.maxY, 0) + 10;
  const depth = top - Math.min(heights.minY, -1) + 10;
  const cam = new THREE.OrthographicCamera(
    -frame.width / 2,
    frame.width / 2,
    frame.height / 2,
    -frame.height / 2,
    0.1,
    depth,
  );
  // Looking straight down with -z up: screen right = +x, screen up = -z.
  cam.up.set(0, 0, -1);
  cam.position.set(cx, top, cz);
  cam.lookAt(cx, top - 1, cz);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  const hidden: THREE.Object3D[] = [];
  const keepSet = new Set(keep);
  for (const child of scene.children) {
    if (keepSet.has(child) || (child as THREE.Light).isLight || !child.visible) continue;
    child.visible = false;
    hidden.push(child);
  }
  const prevBackground = scene.background;
  const fog = scene.fog as THREE.FogExp2 | THREE.Fog | null;
  const prevDensity = fog && "density" in fog ? fog.density : null;
  const prevFar = fog && "far" in fog ? fog.far : null;
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  const pixels = new Uint8Array(w * h * 4);
  try {
    scene.background = null;
    if (fog && "density" in fog) fog.density = 0;
    if (fog && "far" in fog) fog.far = 1e9;
    renderer.autoClear = true;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
  } catch (err) {
    console.warn("KARTA: map render failed", err);
    return null;
  } finally {
    for (const o of hidden) o.visible = true;
    scene.background = prevBackground;
    if (fog && prevDensity !== null && "density" in fog) fog.density = prevDensity;
    if (fog && prevFar !== null && "far" in fog) fog.far = prevFar;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.autoClear = prevAutoClear;
    target.dispose();
  }
  return pixelsToDataUrl(pixels, w, h);
}

/**
 * Turn the linear, bottom-up RGBA read-back into a top-down sRGB image over
 * the water color, stretching its brightness so the brightest parts reach
 * near white (a scene at night would otherwise be a black map).
 */
function pixelsToDataUrl(px: Uint8Array, w: number, h: number): string | null {
  if (typeof document === "undefined") return null;
  // Brightness level: the 97th percentile of the drawn pixels' max channel.
  const hist = new Uint32Array(256);
  let drawn = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 8) continue;
    hist[Math.max(px[i], px[i + 1], px[i + 2])]++;
    drawn++;
  }
  let level = 255;
  if (drawn > 0) {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= drawn * 0.97) {
        level = v;
        break;
      }
    }
  }
  // Linear gain, capped so a truly dark scene doesn't turn into noise.
  const gain = Math.min(16, Math.max(1, 200 / Math.max(1, level)));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  const out = img.data;
  const [wr, wg, wb] = MAP_WATER_RGB;
  for (let y = 0; y < h; y++) {
    const src = (h - 1 - y) * w * 4;
    const dst = y * w * 4;
    for (let x = 0; x < w * 4; x += 4) {
      const a = px[src + x + 3] / 255;
      const r = SRGB_LUT[Math.min(255, Math.round(px[src + x] * gain))];
      const g = SRGB_LUT[Math.min(255, Math.round(px[src + x + 1] * gain))];
      const b = SRGB_LUT[Math.min(255, Math.round(px[src + x + 2] * gain))];
      out[dst + x] = r * a + wr * (1 - a);
      out[dst + x + 1] = g * a + wg * (1 - a);
      out[dst + x + 2] = b * a + wb * (1 - a);
      out[dst + x + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  try {
    return canvas.toDataURL("image/jpeg", 0.88);
  } catch {
    return null;
  }
}

const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Height of the highest visible mesh surface at world (x, z), or null when
 * there is none or it is under the water line (0). Used by the "land on
 * top" height mode.
 */
export function topSurfaceY(
  objects: THREE.Object3D[],
  x: number,
  z: number,
  above = 5000,
): number | null {
  ray.set(new THREE.Vector3(x, above, z), DOWN);
  ray.far = above * 2;
  const hits = ray.intersectObjects(objects, true);
  for (const hit of hits) {
    let visible = true;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      if (!o.visible) {
        visible = false;
        break;
      }
    }
    if (!visible || !(hit.object as THREE.Mesh).isMesh) continue;
    return hit.point.y > 0 ? hit.point.y : null;
  }
  return null;
}
