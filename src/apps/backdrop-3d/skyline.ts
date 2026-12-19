// 3D-BAKGRUND, step 1: find the objects in an equirectangular skybox.
//
// Every environment panorama here has its waterline on the equator (row
// H/2, see the day-night notes), so whatever stands on the water (buildings,
// islands, trees, towers) is a run of "not sky" pixels rising from that row.
// detectSkyline() scans each column up from the horizon and returns how high
// the solid part reaches; findObjects() splits that skyline into separate
// objects. Pure functions on RGBA bytes, so they run in tests and workers.

/** Per column: how high (radians above the horizon) the solid skyline reaches. */
export type SkylineProfile = {
  /** Columns across the full 360° panorama, u = (i + 0.5) / width. */
  width: number;
  /** Elevation of the skyline in each column (radians, 0 = nothing there). */
  elevation: Float32Array;
};

/** One object found on the skyline. */
export type SkylineObject = {
  /** First column (may be negative or past the end: wrap with `mod`). */
  start: number;
  /** Elevation (radians) per column from `start`, padding included. */
  heights: number[];
  /** Columns of padding before / after the object itself, in `heights`. */
  padL: number;
  padR: number;
  /**
   * Whether each end is an outer end, which fades into the dome's sky.
   * Where a long run was cut in two, neither side fades: the right piece
   * starts one column early, on the left piece's last column, at the same
   * depth (see objectGeometry.ts), so the two join without a gap.
   */
  fadeL: boolean;
  fadeR: boolean;
};

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Is this pixel sky? Sky in these photos is blue, or white/bluish-grey
 * clouds: never warmer than it is blue, never greener than blue, not dark,
 * and not a neutral mid grey. Facades, roofs, trees, copper spires, grey
 * stone and land all fail at least one.
 */
export function isSkyPixel(r: number, g: number, b: number): boolean {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  // Mid grey with no blue in it is stone or zinc roofing, not cloud.
  return r - b < 10 && g - b < 15 && lum > 90 && (lum > 150 || b - r > 14);
}

/**
 * The skyline of an RGBA panorama (`data` is width × height × 4 bytes).
 *
 * For each column, walk up from the horizon (past a little far water) and
 * keep the highest non-sky pixel below which at least `solidShare` of the
 * pixels down to the first solid one are non-sky too. A cloud's dark underside high in the sky has mostly sky
 * below it and doesn't count; a thin spire on a building does. Strong edges
 * count as non-sky, which catches grey stone and masts against white sky.
 */
export function detectSkyline(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  solidShare = 0.6,
): SkylineProfile {
  const h0 = Math.floor(height / 2);
  const raw = new Float32Array(width);
  const lumAt = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  // Far water (a river or bay between the camera and the far shore) sits
  // just above the horizon and reflects the sky; skip up to this many rows
  // of it before the first solid pixel.
  const maxSkip = Math.round(height * 0.06);
  const nonSkyAt = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    const l = lumAt(x, y);
    const edge =
      Math.abs(l - lumAt(x, Math.max(0, y - 1))) + Math.abs(l - lumAt(mod(x - 1, width), y));
    return !isSkyPixel(data[i], data[i + 1], data[i + 2]) || edge > 46;
  };
  for (let x = 0; x < width; x++) {
    let base = h0;
    for (let y = h0 - 1; y >= Math.max(0, h0 - maxSkip); y--) {
      if (nonSkyAt(x, y) && y > 0 && nonSkyAt(x, y - 1)) {
        base = y + 1;
        break;
      }
    }
    let solid = 0;
    let best = h0;
    for (let y = base - 1, n = 1; y >= 0; y--, n++) {
      if (nonSkyAt(x, y)) {
        solid++;
        if (solid / n >= solidShare) best = y;
      }
    }
    raw[x] = h0 - best;
  }
  // A 5-wide median across columns drops single-column noise (a lamp post's
  // edge, a seagull) without rounding off real corners.
  const elevation = new Float32Array(width);
  const win: number[] = [];
  for (let x = 0; x < width; x++) {
    win.length = 0;
    for (let k = -2; k <= 2; k++) win.push(raw[mod(x + k, width)]);
    win.sort((a, b) => a - b);
    // rows → radians: the panorama's rows span π.
    elevation[x] = (win[2] / height) * Math.PI;
  }
  return { width, elevation };
}

export type FindObjectsOptions = {
  /** Lowest skyline (radians) that counts as an object. */
  minElevation: number;
  /** Gaps narrower than this (radians) join two runs into one object. */
  joinGap?: number;
  /** Runs narrower than this (radians) are dropped as noise. */
  minWidth?: number;
  /** Runs wider than this (radians) are split at their lowest point. */
  maxWidth?: number;
  /** Fade padding (radians) added on each side of every object. */
  pad?: number;
};

/**
 * Split a skyline into objects: runs of columns at least `minElevation`
 * high, joined across small gaps, with long ones (a whole waterfront) cut at
 * the lowest point of their middle so each piece can sit at its own depth.
 */
export function findObjects(profile: SkylineProfile, opts: FindObjectsOptions): SkylineObject[] {
  const { width, elevation } = profile;
  const colRad = (Math.PI * 2) / width;
  const toCols = (rad: number) => Math.max(1, Math.round(rad / colRad));
  const joinGap = toCols(opts.joinGap ?? (2 * Math.PI) / 180);
  const minWidth = toCols(opts.minWidth ?? (0.8 * Math.PI) / 180);
  const maxWidth = toCols(opts.maxWidth ?? (40 * Math.PI) / 180);
  const pad = Math.round((opts.pad ?? (1.5 * Math.PI) / 180) / colRad);
  const on = (x: number) => elevation[mod(x, width)] >= opts.minElevation;

  // Start scanning at a column that is off, so a run crossing the seam
  // (u = 0/1) stays one run.
  let origin = -1;
  for (let x = 0; x < width; x++) {
    if (!on(x)) {
      origin = x;
      break;
    }
  }
  if (origin < 0) {
    // A skyline all the way round (a city on every side): start at its
    // lowest column, so the ring is opened where it matters least.
    origin = 0;
    for (let x = 1; x < width; x++) if (elevation[x] < elevation[origin]) origin = x;
  }

  // Runs of on-columns, as [start, end) in unwrapped column numbers.
  const runs: [number, number][] = [];
  for (let k = 0; k < width; k++) {
    const x = origin + k;
    if (!on(x)) continue;
    const last = runs[runs.length - 1];
    if (last && x - last[1] <= joinGap) last[1] = x + 1;
    else runs.push([x, x + 1]);
  }
  // The last run may reach round to the first one.
  if (runs.length > 1) {
    const first = runs[0];
    const last = runs[runs.length - 1];
    if (first[0] + width - last[1] <= joinGap) {
      last[1] = first[1] + width;
      runs.shift();
    }
  }

  // [start, end, cut on the left, cut on the right]
  const pieces: [number, number, boolean, boolean][] = [];
  const split = (a: number, b: number, cutL: boolean, cutR: boolean) => {
    if (b - a <= maxWidth) {
      pieces.push([a, b, cutL, cutR]);
      return;
    }
    // Cut at the lowest column of the middle half.
    let cut = a + Math.floor((b - a) / 2);
    let low = Infinity;
    for (let x = a + Math.floor((b - a) / 4); x < b - Math.floor((b - a) / 4); x++) {
      const e = elevation[mod(x, width)];
      if (e < low) {
        low = e;
        cut = x;
      }
    }
    split(a, cut, cutL, true);
    split(cut, b, true, cutR);
  };
  for (const [a, b] of runs) if (b - a >= minWidth) split(a, b, false, false);

  return pieces.map(([a, b, cutL, cutR]) => {
    // Outer ends get fade padding; at a cut the right piece starts on the
    // left piece's last column.
    const padL = cutL ? 1 : pad;
    const padR = cutR ? 0 : pad;
    const heights: number[] = [];
    const edgeL = elevation[mod(a, width)];
    const edgeR = elevation[mod(b - 1, width)];
    for (let x = a - padL; x < b + padR; x++) {
      const e = elevation[mod(x, width)];
      // In outer padding, keep at least the edge height so the fade covers
      // the object's own outline.
      heights.push(x < a && !cutL ? Math.max(e, edgeL) : x >= b ? Math.max(e, edgeR) : e);
    }
    return { start: a - padL, heights, padL, padR, fadeL: !cutL, fadeR: !cutR };
  });
}

/**
 * The skyline widened by `cols` columns each side (running max), used to
 * mask what the dome must stop showing once the objects stand in front.
 */
export function dilateProfile(profile: SkylineProfile, cols: number): Float32Array {
  const { width, elevation } = profile;
  const out = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let m = 0;
    for (let k = -cols; k <= cols; k++) m = Math.max(m, elevation[mod(x + k, width)]);
    out[x] = m;
  }
  return out;
}
