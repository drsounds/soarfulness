import * as THREE from "three";
import type { AppRuntime, SceneAppContext } from "@/core/apps/types";
import { createCloud3DLayer, type Cloud3DLayer } from "./clouds3d";
import { CloudMaskTexture } from "./CloudMaskTexture";
import { CustomCloudLayerFx } from "./CustomCloudLayerFx";
import {
  applyPuffStyle,
  BOTTOM_PUFFS,
  MID_PUFFS,
  SKY_PUFFS,
  SKY_PUFFS_THICKNESS,
} from "./puffStyle";
import type { Clouds3dSettings } from "./settings";

/** One of VÄRLDSGRÄNS's INFINITE CLOUD LAYERS around the camera's altitude. */
export type ExtendCloudSlot = {
  /** Altitude band index: a new index means the slot was recycled. */
  index: number;
  /** World y of the flat layer in that band. */
  y: number;
  /** The band's fixed horizontal pattern offset. */
  jitterX: number;
  jitterZ: number;
};

/**
 * What the host tells the puff layers each frame. The flat decks the puffs
 * sit on (and the water column they sit in) belong to the core app, so the
 * host reads them off its own state and hands them over here.
 */
export type Clouds3dInputs = {
  /** Seconds since the page loaded (animation clock). */
  time: number;
  dt: number;
  /** Fade speed shared with the flat decks (MOLN TONING). */
  fadeSpeed: number;
  /** Camera position; the layers follow it in x/z. */
  camX: number;
  camY: number;
  camZ: number;
  /** Water column: depth in meters and the surface's world y. */
  effectiveDepth: number;
  levelY: number;
  /** Mid deck height as a 0..1 fraction of the water column. */
  midHeight: number;
  /** World y of the sky cloud deck (also while the flat deck is off). */
  skyY: number;
  /** Which flat decks are on (the bottom one only while BOTTEN is MOLN). */
  bottomDeckOn: boolean;
  midDeckOn: boolean;
  skyDeckOn: boolean;
  /** Flat INFINITE CLOUD LAYERS are drawn (needs the sky deck on). */
  extendDeckOn: boolean;
  /** INFINITE CLOUD LAYERS' altitude bands; empty when that option is off. */
  extendSlots: readonly ExtendCloudSlot[];
  sunDir: THREE.Vector3;
  turbidity: number;
  underwater: number;
  /** Deep-water color the puffs fog into. */
  fogColor: THREE.Color;
  insideIndoors: boolean;
  lowEnd: boolean;
};

type BuiltIn = { layer: Cloud3DLayer; mask: CloudMaskTexture; fade: number };
type ExtendFx = { layer: Cloud3DLayer; index: number; fade: number };

/**
 * 3D-MOLN: volumetric puff layers on the seafloor, mid-water and sky decks,
 * in every INFINITE CLOUD LAYER, and in the user's own MOLNLAGER. Each layer
 * follows its deck's altitude; with its style's `standalone` on it shows
 * even while the flat deck is off. The two underwater layers are
 * meter-scale (the water column is only tens of meters deep); the sky ones
 * kilometer-scale.
 */
export class Clouds3dRuntime implements AppRuntime<Clouds3dSettings> {
  private readonly scene: THREE.Scene;
  private readonly sunDir = new THREE.Vector3(0, 1, 0);
  private readonly bottom: BuiltIn;
  private readonly mid: BuiltIn;
  private readonly sky: BuiltIn;
  private readonly extendMask = new CloudMaskTexture();
  private readonly extend: ExtendFx[] = [];
  private readonly custom = new Map<string, CustomCloudLayerFx>();

  constructor(ctx: SceneAppContext) {
    this.scene = ctx.scene;
    const make = (opts: typeof SKY_PUFFS): BuiltIn => {
      const layer = createCloud3DLayer(opts, this.sunDir);
      this.scene.add(layer.mesh);
      return { layer, mask: new CloudMaskTexture(), fade: 0 };
    };
    this.bottom = make(BOTTOM_PUFFS);
    this.mid = make(MID_PUFFS);
    this.sky = make(SKY_PUFFS);
  }

  /** One puff layer per infinite band, sharing the sky layer's puffs. */
  private extendFx(n: number): ExtendFx {
    while (this.extend.length <= n) {
      const layer = this.sky.layer.clone();
      this.scene.add(layer.mesh);
      this.extend.push({ layer, index: Number.NaN, fade: 0 });
    }
    return this.extend[n];
  }

  update(i: Clouds3dInputs, s: Readonly<Clouds3dSettings>) {
    const allowed = !i.insideIndoors;
    const fadeStep = Math.min(1, i.dt * i.fadeSpeed);
    this.sunDir.copy(i.sunDir);
    const shared = (layer: Cloud3DLayer) => {
      const lu = layer.uniforms;
      lu.uTurbidity.value = i.turbidity;
      lu.uUnderwater.value = i.underwater;
      lu.uFogColor.value.copy(i.fogColor);
    };
    const ease = (b: { fade: number }, on: boolean) => {
      b.fade += ((on ? 1 : 0) - b.fade) * fadeStep;
    };

    // Underwater puffs: base on the floor / mid deck, height a fraction of
    // the water column so they never poke through the surface.
    const midFrac = Math.max(0.05, Math.min(0.95, i.midHeight));
    const d = i.effectiveDepth;
    const waterScale = Math.min(1, d / 20);
    const bs = s.bottomClouds3dStyle;
    ease(this.bottom, allowed && s.bottomClouds3d && (i.bottomDeckOn || bs.standalone));
    this.bottom.layer.uniforms.uCenter.value.set(i.camX, -d + i.levelY, i.camZ);
    this.bottom.layer.uniforms.uScroll.value.set(i.time * 0.6, i.time * 0.4);
    shared(this.bottom.layer);
    applyPuffStyle(this.bottom.layer, bs, this.bottom.mask, waterScale, d * 0.25, this.bottom.fade);

    const ms = s.midClouds3dStyle;
    ease(this.mid, allowed && s.midClouds3d && (i.midDeckOn || ms.standalone));
    this.mid.layer.uniforms.uCenter.value.set(
      i.camX,
      -d + d * midFrac - d * 0.06 + i.levelY,
      i.camZ,
    );
    this.mid.layer.uniforms.uScroll.value.set(i.time * 1.6, i.time * 1.0);
    shared(this.mid.layer);
    applyPuffStyle(this.mid.layer, ms, this.mid.mask, waterScale, d * 0.12, this.mid.fade);

    const ss = s.skyClouds3dStyle;
    ease(this.sky, allowed && s.skyClouds3d && (i.skyDeckOn || ss.standalone));
    this.sky.layer.uniforms.uCenter.value.set(i.camX, i.skyY - 60, i.camZ);
    this.sky.layer.uniforms.uScroll.value.set(i.time * 0.8, i.time * 0.52);
    shared(this.sky.layer);
    applyPuffStyle(this.sky.layer, ss, this.sky.mask, 1, SKY_PUFFS_THICKNESS, this.sky.fade);

    // INFINITE CLOUD LAYERS: one puff field per altitude band, each fading
    // in fresh when its slot is recycled to a new band.
    const es = s.extendClouds3dStyle;
    const extendOn = allowed && s.extendClouds3d && (i.extendDeckOn || es.standalone);
    const slots = i.extendSlots;
    for (let n = 0; n < Math.max(slots.length, this.extend.length); n++) {
      const slot = slots[n];
      if (!slot && n >= this.extend.length) break;
      const fx = this.extendFx(n);
      if (slot && fx.index !== slot.index) {
        fx.index = slot.index;
        fx.fade = 0;
      }
      ease(fx, extendOn && !!slot);
      if (slot) {
        fx.layer.uniforms.uCenter.value.set(i.camX, slot.y - 60, i.camZ);
        fx.layer.uniforms.uScroll.value.set(
          i.time * 0.8 + slot.jitterX,
          i.time * 0.52 + slot.jitterZ,
        );
      }
      shared(fx.layer);
      applyPuffStyle(fx.layer, es, this.extendMask, 1, SKY_PUFFS_THICKNESS, fx.fade);
    }

    // MOLNLAGER: the user's own layers, created and dropped with the list.
    const seen = new Set<string>();
    for (const layer of s.clouds3dLayers) {
      seen.add(layer.id);
      let fx = this.custom.get(layer.id);
      if (!fx) {
        fx = new CustomCloudLayerFx(this.scene, this.sunDir, layer.id);
        this.custom.set(layer.id, fx);
      }
      fx.update(layer, {
        time: i.time,
        fadeStep,
        camX: i.camX,
        camY: i.camY,
        camZ: i.camZ,
        levelY: i.levelY,
        allowed,
        lowEnd: i.lowEnd,
        turbidity: i.turbidity,
        underwater: i.underwater,
        fogColor: i.fogColor,
      });
    }
    for (const [id, fx] of this.custom) {
      if (seen.has(id)) continue;
      fx.dispose();
      this.custom.delete(id);
    }
  }

  dispose() {
    for (const fx of this.extend) {
      this.scene.remove(fx.layer.mesh);
      fx.layer.dispose();
    }
    this.extend.length = 0;
    this.extendMask.dispose();
    for (const b of [this.bottom, this.mid, this.sky]) {
      this.scene.remove(b.layer.mesh);
      b.layer.dispose();
      b.mask.dispose();
    }
    for (const fx of this.custom.values()) fx.dispose();
    this.custom.clear();
  }
}
