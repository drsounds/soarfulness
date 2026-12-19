// 3D-BAKGRUND, step 2: the "clean plate". Once the objects stand in front of
// the dome as real geometry, the dome must stop showing them too, or they'd
// be seen twice as soon as you move. fillCleanPlate() paints the sky in over
// every masked object with a smooth push-pull fill from the sky around it,
// so what peeks out behind an object is plausible, streak-free sky.

import { dilateProfile, type SkylineObject, type SkylineProfile } from "./skyline";

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Per profile column: the elevation (radians) the dome has to paint over,
 * 0 where no object stands. Covers each object's core (not its fade pad)
 * plus `grow` columns, and the skyline widened the same way, so the photo's
 * own anti-aliased outline goes too.
 */
export function plateMask(
  profile: SkylineProfile,
  objects: SkylineObject[],
  grow = 2,
): Float32Array {
  const { width } = profile;
  const wide = dilateProfile(profile, grow);
  const mask = new Float32Array(width);
  for (const o of objects) {
    const a = o.start + o.padL - grow;
    const b = o.start + o.heights.length - o.padR + grow;
    for (let x = a; x < b; x++) {
      const i = mod(x, width);
      mask[i] = Math.max(mask[i], wide[i]);
    }
  }
  return mask;
}

/**
 * Paint sky over the masked region of an RGBA panorama, in place.
 *
 * `mask` has one entry per profile column (any width; it's stretched over
 * the image), `shift` moves it by a fraction of the panorama (for a night
 * image whose manifest rotation differs from the day one it was found on).
 * `marginRows` extra rows above the skyline are painted over too.
 */
export function fillCleanPlate(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  mask: Float32Array,
  shift = 0,
  marginRows = Math.ceil(height / 300),
): boolean {
  const h0 = Math.floor(height / 2);
  const mw = mask.length;
  // First masked row per image column (h0 = nothing masked).
  const top = new Int32Array(width);
  let any = false;
  for (let x = 0; x < width; x++) {
    const m = mask[mod(Math.floor(((x + 0.5) / width + shift) * mw), mw)];
    if (m <= 0) {
      top[x] = h0;
      continue;
    }
    any = true;
    top[x] = Math.max(0, h0 - Math.ceil((m / Math.PI) * height) - marginRows);
  }
  if (!any) return false;

  // Fill the masked pixels of the sky half with a push-pull fill: average
  // the known sky down to coarser and coarser levels, then blend back up.
  // Every hole ends up a smooth blend of the sky around it (mostly above,
  // the horizon haze from the sides), with no streaks. The water half below
  // the horizon holds the photo's reflections, so it doesn't feed the fill.
  const n = width * h0;
  const rgb = new Float32Array(n * 3);
  const wt = new Float32Array(n);
  for (let y = 0; y < h0; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (y >= top[x]) continue;
      const i = p * 4;
      rgb[p * 3] = data[i];
      rgb[p * 3 + 1] = data[i + 1];
      rgb[p * 3 + 2] = data[i + 2];
      wt[p] = 1;
    }
  }
  pushPull(rgb, wt, width, h0);
  for (let y = 0; y < h0; y++) {
    for (let x = 0; x < width; x++) {
      if (y < top[x]) continue;
      const p = y * width + x;
      const i = p * 4;
      data[i] = rgb[p * 3];
      data[i + 1] = rgb[p * 3 + 1];
      data[i + 2] = rgb[p * 3 + 2];
      data[i + 3] = 255;
    }
  }
  return true;
}

/**
 * Push-pull hole filling, in place: `rgb` holds colors where `wt` is 1 and
 * gets them filled in where it is 0 (weights in between blend).
 */
export function pushPull(rgb: Float32Array, wt: Float32Array, w: number, h: number) {
  if (w <= 2 || h <= 2) {
    let r = 0;
    let g = 0;
    let b = 0;
    let s = 0;
    for (let p = 0; p < w * h; p++) {
      r += rgb[p * 3] * wt[p];
      g += rgb[p * 3 + 1] * wt[p];
      b += rgb[p * 3 + 2] * wt[p];
      s += wt[p];
    }
    if (s > 0) {
      for (let p = 0; p < w * h; p++) {
        const k = 1 - Math.min(1, wt[p]);
        rgb[p * 3] = rgb[p * 3] * (1 - k) + (r / s) * k;
        rgb[p * 3 + 1] = rgb[p * 3 + 1] * (1 - k) + (g / s) * k;
        rgb[p * 3 + 2] = rgb[p * 3 + 2] * (1 - k) + (b / s) * k;
      }
    }
    return;
  }
  const cw = Math.ceil(w / 2);
  const ch = Math.ceil(h / 2);
  const crgb = new Float32Array(cw * ch * 3);
  const cwt = new Float32Array(cw * ch);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const q = (y >> 1) * cw + (x >> 1);
      const k = wt[p];
      if (k <= 0) continue;
      crgb[q * 3] += rgb[p * 3] * k;
      crgb[q * 3 + 1] += rgb[p * 3 + 1] * k;
      crgb[q * 3 + 2] += rgb[p * 3 + 2] * k;
      cwt[q] += k;
    }
  }
  for (let q = 0; q < cw * ch; q++) {
    if (cwt[q] > 0) {
      crgb[q * 3] /= cwt[q];
      crgb[q * 3 + 1] /= cwt[q];
      crgb[q * 3 + 2] /= cwt[q];
      cwt[q] = Math.min(1, cwt[q]);
    }
  }
  pushPull(crgb, cwt, cw, ch);
  // Back up: blend each pixel toward the (bilinear) coarse color by how
  // little it knows itself.
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ch - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(ch - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const k = 1 - Math.min(1, wt[p]);
      if (k <= 0) continue;
      const fx = Math.min(cw - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(cw - 1, x0 + 1);
      const tx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const a = crgb[(y0 * cw + x0) * 3 + c] * (1 - tx) + crgb[(y0 * cw + x1) * 3 + c] * tx;
        const b = crgb[(y1 * cw + x0) * 3 + c] * (1 - tx) + crgb[(y1 * cw + x1) * 3 + c] * tx;
        rgb[p * 3 + c] = rgb[p * 3 + c] * (1 - k) + (a * (1 - ty) + b * ty) * k;
      }
      wt[p] = 1;
    }
  }
}
