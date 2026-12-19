import type { Cloud3DLayer, Cloud3DLayerOptions } from "./clouds3d";
import type { Cloud3dStyle } from "./cloudLayers";
import type { CloudMaskTexture } from "./CloudMaskTexture";

/** Puff fields at sky scale (kilometers) and water scale (meters). */
export const SKY_PUFFS: Cloud3DLayerOptions = {
  tileSize: 16000,
  clusterCount: 260,
  puffsPerCluster: 10,
  clusterRadius: [120, 420],
  puffRadius: [45, 150],
  seed: 37,
  maxCountScale: 4,
};
export const SKY_PUFFS_THICKNESS = 260;

export const MID_PUFFS: Cloud3DLayerOptions = {
  tileSize: 600,
  clusterCount: 220,
  puffsPerCluster: 9,
  clusterRadius: [2, 6],
  puffRadius: [1, 3],
  seed: 23,
  maxCountScale: 4,
};

export const BOTTOM_PUFFS: Cloud3DLayerOptions = {
  tileSize: 600,
  clusterCount: 260,
  puffsPerCluster: 9,
  clusterRadius: [2, 7],
  puffRadius: [1.2, 3.5],
  seed: 11,
  maxCountScale: 4,
};

/**
 * Applies a layer's look (size, amount, height, colors, shading, opacity,
 * painted map) to a puff layer. `radiusScale`/`thickness` are the layer's
 * own base values before the style's multipliers; `fade` the 0..1 on/off ease.
 */
export function applyPuffStyle(
  layer: Cloud3DLayer,
  style: Cloud3dStyle,
  mask: CloudMaskTexture,
  radiusScale: number,
  thickness: number,
  fade: number,
) {
  const u = layer.uniforms;
  mask.set(style.mask);
  u.uMask.value = mask.texture;
  u.uMaskOn.value = mask.active ? 1 : 0;
  u.uRadiusScale.value = radiusScale * style.size;
  u.uThickness.value = thickness * style.thickness;
  u.uLitColor.value.set(style.color);
  u.uShadowColor.value.set(style.shadeColor);
  u.uShading.value = style.shading;
  u.uBrightness.value = style.brightness;
  u.uOpacity.value = fade * style.opacity;
  layer.setCount(style.count);
  layer.mesh.visible = fade > 0.003 && style.opacity > 0;
}
