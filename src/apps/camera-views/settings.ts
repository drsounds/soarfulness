// KAMERAVYER settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted`). Defaults leave the camera exactly as
// before: first person, no depth of field, no extra windows.

/**
 * How a view follows the bather:
 * - eye: first person, the camera is the bather's eyes (as before);
 * - orbit: from a side (angle) at a distance and height, turning with the bather;
 * - fixedTrack: no zoom; the camera is put at the side/distance/height spot
 *   and stays there (it doesn't follow), turning to look at the bather
 *   (stored as "zoomTrack" before, which now reads as this);
 * - zoomFreeze: zooms out, then the camera stops still while the bather
 *   moves freely;
 * - follow: a soft chase camera (like a car game's) that trails the bather
 *   at the side/distance/height with lag, see the follow* settings.
 */
export type CamViewMode = "eye" | "orbit" | "fixedTrack" | "zoomFreeze" | "follow";

export const CAM_VIEW_MODES: readonly CamViewMode[] = [
  "eye",
  "orbit",
  "fixedTrack",
  "zoomFreeze",
  "follow",
];

/** One view: the main screen's, or a window's. */
export type CamViewSpec = {
  mode: CamViewMode;
  /** Degrees around the bather: 0 behind, 90 left, 180 front, 270 right. */
  angle: number;
  /** Metres from the bather's eyes (orbit, and where a zoom starts). */
  distance: number;
  /** Metres above the eyes. */
  height: number;
  /** Metres a zoom-out adds to the distance (its magnitude). */
  zoom: number;
  /** Seconds the zoom-out takes. */
  zoomTime: number;
  /** Soft follow: seconds the camera's position takes to catch up (lag). */
  followLag: number;
  /** Soft follow: seconds the camera takes to swing round behind a turn. */
  followTurnLag: number;
  /** Soft follow: seconds the camera's aim takes to settle on the bather. */
  followAimLag: number;
  /** Soft follow: aim this many seconds of movement ahead of the bather. */
  followLookAhead: number;
};

/** An extra view in a window on the main screen. */
export type CamViewWindow = CamViewSpec & {
  id: number;
  /** Left / top / width / height as fractions of the screen. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Field of view, degrees. */
  fov: number;
};

export type CameraViewsSettings = {
  camViewMode: CamViewMode;
  camViewAngle: number;
  camViewDistance: number;
  camViewHeight: number;
  camViewZoom: number;
  camViewZoomTime: number;
  camViewFollowLag: number;
  camViewFollowTurnLag: number;
  camViewFollowAimLag: number;
  camViewFollowLookAhead: number;
  /**
   * BLÄNDARE: f-number of the main camera's lens (smaller = more blur away
   * from the focus); 0 = everything sharp (no depth of field).
   */
  camViewAperture: number;
  /** Focus distance in metres; 0 = on the bather (10 m in first person). */
  camViewFocus: number;
  /** Most blur, % of the screen width. */
  camViewMaxBlur: number;
  /** Extra views in windows on the main screen. */
  camViewWindows: CamViewWindow[];
  /** How often the windows redraw (frames per second; 0 = every frame). */
  camViewWindowFps: number;
  /** Window picture resolution relative to the screen's (0.25..1). */
  camViewWindowRes: number;
};

/** Soft follow defaults: a gentle chase cam that settles in about a second. */
export const FOLLOW_DEFAULTS = {
  followLag: 0.6,
  followTurnLag: 1.2,
  followAimLag: 0.25,
  followLookAhead: 0.4,
} as const;

export const CAMERA_VIEWS_DEFAULTS: CameraViewsSettings = {
  camViewMode: "eye",
  camViewAngle: 0,
  camViewDistance: 3,
  camViewHeight: 0.5,
  camViewZoom: 25,
  camViewZoomTime: 2,
  camViewFollowLag: FOLLOW_DEFAULTS.followLag,
  camViewFollowTurnLag: FOLLOW_DEFAULTS.followTurnLag,
  camViewFollowAimLag: FOLLOW_DEFAULTS.followAimLag,
  camViewFollowLookAhead: FOLLOW_DEFAULTS.followLookAhead,
  camViewAperture: 0,
  camViewFocus: 0,
  camViewMaxBlur: 2,
  camViewWindows: [],
  camViewWindowFps: 30,
  camViewWindowRes: 0.6,
};

export const CAMERA_VIEWS_SETTING_KEYS = Object.keys(
  CAMERA_VIEWS_DEFAULTS,
) as (keyof CameraViewsSettings)[];

/** Side buttons: the angle each one sets. */
export const CAM_VIEW_SIDES = [
  { id: "behind", angle: 0 },
  { id: "left", angle: 90 },
  { id: "front", angle: 180 },
  { id: "right", angle: 270 },
] as const;

/** Most windows at once (each one draws the scene again). */
export const MAX_CAM_VIEW_WINDOWS = 4;

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function sanitizeCamViewMode(v: unknown): CamViewMode {
  // The old zoom-out + track mode is now the fixed (no zoom) tracking view.
  if (v === "zoomTrack") return "fixedTrack";
  return CAM_VIEW_MODES.includes(v as CamViewMode) ? (v as CamViewMode) : "eye";
}

/** Angle in 0..360. */
export function wrapAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function sanitizeWindow(v: unknown, i: number): CamViewWindow | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const w = clamp(num(o.w, 0.32), 0.08, 1);
  const h = clamp(num(o.h, 0.24), 0.06, 1);
  return {
    id: Math.max(1, Math.round(num(o.id, i + 1))),
    mode: sanitizeCamViewMode(o.mode),
    angle: wrapAngle(num(o.angle, 180)),
    // Typed values are kept (only nonsense is refused), not clamped to the sliders.
    distance: Math.max(0, num(o.distance, 3)),
    height: num(o.height, 0.5),
    zoom: Math.max(0, num(o.zoom, 25)),
    zoomTime: Math.max(0, num(o.zoomTime, 2)),
    followLag: Math.max(0, num(o.followLag, FOLLOW_DEFAULTS.followLag)),
    followTurnLag: Math.max(0, num(o.followTurnLag, FOLLOW_DEFAULTS.followTurnLag)),
    followAimLag: Math.max(0, num(o.followAimLag, FOLLOW_DEFAULTS.followAimLag)),
    followLookAhead: num(o.followLookAhead, FOLLOW_DEFAULTS.followLookAhead),
    x: clamp(num(o.x, 0.05), 0, 1 - w),
    y: clamp(num(o.y, 0.1), 0, 1 - h),
    w,
    h,
    fov: clamp(num(o.fov, 60), 5, 170),
  };
}

export function sanitizeCamViewWindows(v: unknown): CamViewWindow[] {
  if (!Array.isArray(v)) return [];
  const out: CamViewWindow[] = [];
  const ids = new Set<number>();
  for (let i = 0; i < v.length && out.length < MAX_CAM_VIEW_WINDOWS; i++) {
    const w = sanitizeWindow(v[i], i);
    if (!w) continue;
    while (ids.has(w.id)) w.id++;
    ids.add(w.id);
    out.push(w);
  }
  return out;
}

/** A new window, placed so it doesn't sit exactly on the last one. */
export function newCamViewWindow(existing: readonly CamViewWindow[]): CamViewWindow {
  const id = existing.reduce((m, w) => Math.max(m, w.id), 0) + 1;
  const n = existing.length;
  // Front view first (the one you can't get from your own eyes), then the sides.
  const angle = [180, 90, 270, 0][n % 4];
  return {
    id,
    mode: "orbit",
    angle,
    // Windows are small: a little closer and narrower than the main view.
    distance: 2.2,
    height: 0.4,
    zoom: 25,
    zoomTime: 2,
    ...FOLLOW_DEFAULTS,
    x: n % 2 === 0 ? 0.02 : 0.64,
    y: 0.12 + Math.floor(n / 2) * 0.3,
    w: 0.34,
    h: 0.26,
    fov: 50,
  };
}

/** Per-key normalizers for useAppSettings (stored values can be anything). */
export const CAMERA_VIEWS_NORMALIZERS: {
  [K in keyof CameraViewsSettings]?: (v: CameraViewsSettings[K]) => CameraViewsSettings[K];
} = {
  camViewMode: sanitizeCamViewMode,
  camViewAngle: (v) => wrapAngle(num(v, 0)),
  camViewWindows: sanitizeCamViewWindows,
};

/** The main screen's view, from the settings. */
export function mainCamViewSpec(s: Readonly<CameraViewsSettings>): CamViewSpec {
  return {
    mode: s.camViewMode,
    angle: s.camViewAngle,
    distance: s.camViewDistance,
    height: s.camViewHeight,
    zoom: s.camViewZoom,
    zoomTime: s.camViewZoomTime,
    followLag: s.camViewFollowLag,
    followTurnLag: s.camViewFollowTurnLag,
    followAimLag: s.camViewFollowAimLag,
    followLookAhead: s.camViewFollowLookAhead,
  };
}
