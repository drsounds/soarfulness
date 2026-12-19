import * as THREE from "three";
import { createCloud3DLayer, type Cloud3DLayer } from "./clouds3d";
import type { CustomCloudLayer } from "./cloudLayers";
import { CloudMaskTexture } from "./CloudMaskTexture";
import { FlatCloudSheet } from "./FlatCloudSheet";
import { applyPuffStyle, MID_PUFFS, SKY_PUFFS, SKY_PUFFS_THICKNESS } from "./puffStyle";

/** What the runtime hands each own layer every frame. */
export type CustomCloudFrame = {
  time: number;
  /** 0..1 step toward the on/off target this frame (MOLN TONING). */
  fadeStep: number;
  camX: number;
  camY: number;
  camZ: number;
  /** World y of the water surface. */
  levelY: number;
  /** False hides the layer (indoors, app off). */
  allowed: boolean;
  /** LOW GRAPHICS MODE: the flat sheet's live noise is skipped. */
  lowEnd: boolean;
  turbidity: number;
  underwater: number;
  fogColor: THREE.Color;
};

function hashSeed(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}

/**
 * One MOLNLAGER layer in the scene: a flat sheet and/or a 3D puff field at
 * the layer's altitude. Above the water it is sky-sized (kilometers), under
 * it water-sized (meters); crossing the surface rebuilds the puffs.
 */
export class CustomCloudLayerFx {
  private readonly scene: THREE.Scene;
  private readonly sunDir: THREE.Vector3;
  private readonly seed: number;
  private readonly mask = new CloudMaskTexture();
  private scale: "sky" | "water" | null = null;
  private puffs: Cloud3DLayer | null = null;
  private sheet: FlatCloudSheet | null = null;
  private puffFade = 0;
  private sheetFade = 0;

  constructor(scene: THREE.Scene, sunDir: THREE.Vector3, id: string) {
    this.scene = scene;
    this.sunDir = sunDir;
    this.seed = hashSeed(id);
  }

  private ensureScale(scale: "sky" | "water") {
    if (this.scale === scale) return;
    this.disposeMeshes();
    this.scale = scale;
    const opts = scale === "sky" ? SKY_PUFFS : MID_PUFFS;
    this.puffs = createCloud3DLayer({ ...opts, seed: opts.seed * 31 + this.seed }, this.sunDir);
    this.sheet = new FlatCloudSheet(opts.tileSize);
    this.scene.add(this.puffs.mesh);
    this.scene.add(this.sheet.mesh);
  }

  update(layer: CustomCloudLayer, f: CustomCloudFrame) {
    const altitude = layer.altitude;
    this.ensureScale(altitude >= 0 ? "sky" : "water");
    const puffs = this.puffs!;
    const sheet = this.sheet!;
    const sky = this.scale === "sky";
    const on = layer.on && f.allowed;
    this.puffFade += ((on && layer.puffs ? 1 : 0) - this.puffFade) * f.fadeStep;
    this.sheetFade += ((on && layer.flat && !f.lowEnd ? 1 : 0) - this.sheetFade) * f.fadeStep;
    const y = f.levelY + altitude;
    const thickness = sky ? SKY_PUFFS_THICKNESS : 3;
    const scrollX = f.time * (sky ? 0.8 : 1.6);
    const scrollZ = f.time * (sky ? 0.52 : 1.0);

    const pu = puffs.uniforms;
    // Puffs sit with their base a little under the sheet, crowns above it.
    pu.uCenter.value.set(f.camX, y - thickness * layer.thickness * 0.3, f.camZ);
    pu.uScroll.value.set(scrollX, scrollZ);
    pu.uTurbidity.value = f.turbidity;
    pu.uUnderwater.value = f.underwater;
    pu.uFogColor.value.copy(f.fogColor);
    applyPuffStyle(puffs, layer, this.mask, 1, thickness, this.puffFade);

    const su = sheet.uniforms;
    sheet.mesh.position.set(f.camX, y, f.camZ);
    sheet.mesh.visible = this.sheetFade > 0.003 && layer.opacity > 0;
    su.uScroll.value.set(scrollX, scrollZ);
    su.uNoiseScale.value = (sky ? 900 : 14) * layer.size;
    su.uThreshold.value = Math.max(0.2, Math.min(0.8, 0.5 - 0.08 * Math.log2(layer.count)));
    su.uMask.value = this.mask.texture;
    su.uMaskOn.value = this.mask.active ? 1 : 0;
    su.uLitColor.value.set(layer.color);
    su.uShadowColor.value.set(layer.shadeColor);
    su.uShading.value = layer.shading;
    su.uBrightness.value = layer.brightness;
    su.uOpacity.value = this.sheetFade * layer.opacity;
    su.uSunDir.value.copy(this.sunDir);
    su.uFromBelow.value = THREE.MathUtils.smoothstep(y - f.camY, -2, 2);
    su.uTurbidity.value = f.turbidity;
    su.uUnderwater.value = f.underwater;
    su.uFogColor.value.copy(f.fogColor);
  }

  private disposeMeshes() {
    if (this.puffs) {
      this.scene.remove(this.puffs.mesh);
      this.puffs.dispose();
      this.puffs = null;
    }
    if (this.sheet) {
      this.scene.remove(this.sheet.mesh);
      this.sheet.dispose();
      this.sheet = null;
    }
  }

  dispose() {
    this.disposeMeshes();
    this.mask.dispose();
  }
}
