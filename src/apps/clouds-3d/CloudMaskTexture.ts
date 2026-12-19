import * as THREE from "three";
import { CLOUD_MASK_RES, decodeMask } from "./cloudLayers";

/**
 * A painted structure map (Cloud3dStyle.mask) as a small repeating texture,
 * re-uploaded only when the mask string changes. Red holds the 0..1 value.
 */
export class CloudMaskTexture {
  readonly texture: THREE.DataTexture;
  private readonly data: Uint8Array;
  private current: string | null = null;

  constructor() {
    const R = CLOUD_MASK_RES;
    this.data = new Uint8Array(R * R * 4);
    this.texture = new THREE.DataTexture(this.data, R, R, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.set("");
  }

  /** True when the mask paints something (an empty mask means "everywhere"). */
  get active() {
    return this.current !== "" && this.current !== null;
  }

  set(mask: string) {
    if (mask === this.current) return;
    this.current = mask;
    const cells = decodeMask(mask);
    for (let i = 0; i < cells.length; i++) {
      const v = Math.round(cells[i] * 255);
      this.data[i * 4] = v;
      this.data[i * 4 + 1] = v;
      this.data[i * 4 + 2] = v;
      this.data[i * 4 + 3] = 255;
    }
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
