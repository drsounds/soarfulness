import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { toEmbedUrl } from "./youtubeEmbed";

// The two physical shapes a panel can take — a landscape smart TV or a
// portrait mobile — each with its own native pixel footprint. Purely a
// dimension/shape choice; it has no effect on what's shown inside.
export type DeviceKind = "tv" | "mobile";

// Persisted shape of a single "TV apparatus". Position/rotation/scale are
// plain three.js world-space numbers; the DOM panel itself always renders at
// a fixed native pixel size (per `device`, see SIZES) so the embedded page
// stays crisp — resizing the panel only changes `scale`, never the iframe's
// own resolution.
export type TVState = {
  id: string;
  url: string;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  device: DeviceKind;
};

const STORAGE_KEY = "aquafulness:tvs:v1";
const SIZES: Record<DeviceKind, { w: number; h: number }> = {
  tv: { w: 480, h: 270 },
  mobile: { w: 300, h: 620 },
};
const DEFAULT_SCALE = 0.02;
const MIN_SCALE = 0.006;
// High enough that, dragged far along Z and scaled all the way up, a panel
// can become a gigantic screen looming in the sky (width * MAX_SCALE can
// reach 1440 world units — bigger than the 800-unit sky dome radius).
const MAX_SCALE = 3;
const SPAWN_DISTANCE = 9;
// A newly-cast "tv" defaults to a cinema-screen presence — big enough to
// dominate the current view rather than sit modestly inside it — while a
// "mobile" still spawns at the older, phone-scale SPAWN_DISTANCE/fraction
// (see addTV). Distance is pushed out well past SPAWN_DISTANCE so a screen
// this wide doesn't clip through the near plane at typical FOVs; fraction
// deliberately exceeds 1 (the fit helper's normal 0–1 "fraction of the
// viewport" range) so the screen edges intentionally run past the sides of
// the view, the way a real cinema screen fills your peripheral vision.
const CINEMA_DISTANCE = 26;
const CINEMA_FRACTION = 2.2;

function isLikelyUrl(text: string): boolean {
  const t = text.trim();
  if (!t || /\s/.test(t)) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return true;
  return /^[^./]+(\.[^./]+)+$/.test(t) || t.startsWith("localhost");
}

// Whatever was typed into the address field: a bare domain or full URL loads
// directly, anything else runs as a web search — the same rule a phone's
// combined search+address bar uses.
export function resolveAddress(text: string): string {
  const t = text.trim();
  if (!t) return "";
  if (isLikelyUrl(t)) {
    return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(t)}`;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `tv-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function loadTVs(): TVState[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const num = (v: unknown, fallback: number) =>
      typeof v === "number" && Number.isFinite(v) ? v : fallback;
    return parsed
      .filter((t): t is Record<string, unknown> => !!t && typeof t === "object")
      .map((t): TVState => ({
        id: typeof t.id === "string" ? t.id : makeId(),
        url: typeof t.url === "string" ? t.url : "",
        x: num(t.x, 0),
        y: num(t.y, 2),
        z: num(t.z, 0),
        rotX: num(t.rotX, 0),
        rotY: num(t.rotY, 0),
        rotZ: num(t.rotZ, 0),
        scale: clamp(num(t.scale, DEFAULT_SCALE), MIN_SCALE, MAX_SCALE),
        device: t.device === "mobile" ? "mobile" : "tv",
      }));
  } catch {
    return [];
  }
}

let stylesInjected = false;
function ensureStyles() {
  if (stylesInjected || typeof document === "undefined") return;
  if (document.getElementById("aqf-tv-styles")) {
    stylesInjected = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "aqf-tv-styles";
  style.textContent = `
    .aqf-tv-panel {
      display: flex; flex-direction: column;
      background: #0b1620; border-radius: 10px; overflow: hidden;
      box-shadow: 0 20px 60px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08);
      font-family: "Bungalow Sans", system-ui, -apple-system, sans-serif;
      /* pointer-events is an inherited CSS property, and the CSS3D root
         element (see the constructor) sets pointer-events:none on itself so
         real clicks over empty 3D space fall through to whatever's behind
         it. Without this override, every panel — including the iframe
         inside it — would inherit that none, so the browser's *native* hit
         test would correctly (per CSS semantics) skip straight past the
         panel to the WebGL canvas underneath on every real click/touch, no
         matter how correctly it's positioned. That's the actual root cause
         of the "clicks don't reach the embedded page" gap this project
         spent a long time working around with a synthetic pointer-event
         redirect (see setupPointerRedirect) — that redirect can dispatch
         synthetic events on this document's own elements (buttons, inputs),
         but it can never deliver a click *into* a cross-origin iframe's
         content, which only the browser's own native, trusted hit-test can
         do. Restoring auto here is what actually fixes that.
         Deliberately no touch-action override here — touch-action
         restrictions cascade to descendants with no way for a child to opt
         back out, so leaving the panel root unrestricted is what lets
         .aqf-tv-screen/.aqf-tv-iframe below fall through to their own
         default (auto), which is required for real single-finger touch to
         reach the embedded page at all (scrolling, tapping links). Every
         control that needs its own drag gesture already declares
         touch-action: none individually below. */
      pointer-events: auto;
    }
    .aqf-tv-titlebar {
      display: flex; align-items: center; gap: 6px; padding: 6px 8px;
      background: rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.08);
      flex: 0 0 auto;
      /* Lets the two-finger move/scale/rotate gesture take over instead of
         the browser's native pinch-zoom/pan when started from the title bar. */
      touch-action: none;
    }
    .aqf-tv-url {
      flex: 1 1 auto; min-width: 0; background: rgba(0,0,0,0.35);
      border: 1px solid rgba(255,255,255,0.15); border-radius: 999px;
      color: #fff; font-size: 12px; padding: 5px 10px; outline: none;
    }
    .aqf-tv-url::placeholder { color: rgba(255,255,255,0.4); }
    .aqf-tv-btn {
      flex: 0 0 auto; width: 26px; height: 26px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.9); font-size: 13px; line-height: 1; cursor: pointer;
      display: flex; align-items: center; justify-content: center; touch-action: none;
    }
    .aqf-tv-btn:active { background: rgba(255,255,255,0.25); }
    .aqf-tv-screen { position: relative; flex: 1 1 auto; background: #000; min-height: 0; }
    .aqf-tv-placeholder {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      color: rgba(255,255,255,0.35); font-size: 11px; letter-spacing: 0.08em; text-align: center; padding: 0 16px;
    }
    /* The panel's actual iframe — see "live overlay" below for why this
       lives in a totally separate, non-3D-transformed layer rather than
       inside .aqf-tv-screen. touch-action left at its default (auto):
       unlike everything else in this stylesheet, this element genuinely
       needs the browser's native scroll/tap handling to reach the embedded
       page (that's the whole point of moving it out here). */
    .aqf-tv-live-iframe {
      position: absolute; border: 0; border-radius: 6px; display: none; pointer-events: auto;
    }

    /* The dev-only placement chrome (move/rotate/scale toolbar, resize
       corner, pivot dot) is hidden by default so a panel is nothing but its
       title bar and screen — and only appears while the app's global edit
       mode is active for precise placement. */
    .aqf-tv-resize, .aqf-tv-pivot, .aqf-tv-toolbar { display: none; }
    .aqf-tv-panel.aqf-edit-mode .aqf-tv-resize { display: block; }
    .aqf-tv-panel.aqf-edit-mode .aqf-tv-pivot { display: block; }
    .aqf-tv-panel.aqf-edit-mode .aqf-tv-toolbar { display: flex; }
    .aqf-tv-resize {
      position: absolute; right: 2px; bottom: 2px; width: 18px; height: 18px; cursor: nwse-resize;
      touch-action: none; border-right: 2px solid rgba(255,255,255,0.5); border-bottom: 2px solid rgba(255,255,255,0.5);
      border-bottom-right-radius: 4px;
    }
    .aqf-tv-pivot {
      position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px; margin-left: -4px;
      border-radius: 999px; background: #fff; box-shadow: 0 0 0 2px rgba(0,0,0,0.6);
      pointer-events: none;
    }
    /* Transform toolbar: axis-constrained move (X/Y/Z, Blender-style
       colors), free (unconstrained) move, and pivot rotate — dragging each
       handle manipulates the panel around its own pivot (its position), the
       same model 3D DCC tools use for their move/rotate gizmos. */
    .aqf-tv-toolbar {
      align-items: center; gap: 5px; padding: 5px 8px;
      background: rgba(0,0,0,0.25); border-bottom: 1px solid rgba(255,255,255,0.06);
      flex: 0 0 auto;
      touch-action: none;
    }
    .aqf-tv-axis {
      flex: 0 0 auto; width: 24px; height: 22px; border-radius: 6px;
      display: flex; align-items: center; justify-content: center;
      font-size: 11px; font-weight: 600; color: #fff; cursor: grab; touch-action: none;
      border: 1px solid rgba(255,255,255,0.25);
    }
    .aqf-tv-axis:active { cursor: grabbing; filter: brightness(1.3); }
    .aqf-tv-axis-free { background: rgba(255,255,255,0.14); font-size: 13px; }
    .aqf-tv-axis-x { background: rgba(229,72,77,0.75); }
    .aqf-tv-axis-y { background: rgba(48,164,108,0.75); }
    .aqf-tv-axis-z { background: rgba(59,130,246,0.75); }
    .aqf-tv-axis-rot { background: rgba(255,255,255,0.14); margin-left: auto; }
  `;
  document.head.appendChild(style);
  stylesInjected = true;
}

type TVEntry = {
  state: TVState;
  object: CSS3DObject;
  urlInput: HTMLInputElement;
  // The panel's real, interactive iframe — lives in the manager's liveLayer
  // (see below), *not* inside the CSS3D-rendered `screenEl`. Its on-screen
  // position/size is copied from screenEl's rect every frame in render().
  iframe: HTMLIFrameElement;
  // The CSS3D-rendered `.aqf-tv-screen` div — purely visual now (its
  // perspective-correct on-screen rect is what `iframe` above is
  // positioned to match every frame); it no longer holds the iframe itself.
  screenEl: HTMLDivElement;
  placeholder: HTMLDivElement;
  // Ordered most-specific-first; see setupPointerRedirect for why this exists.
  hitTargets: HTMLElement[];
  // Invisible WebGL stand-in for the panel — see occluders below.
  occluder: THREE.Mesh;
  // In-scene 3D transform gizmo — see "3D transform gizmo" below.
  gizmoGroup: THREE.Group;
};

// A CSS3DRenderer layer is just a DOM overlay — it always paints in front of
// (or behind) the WebGL canvas as a whole, with no per-pixel awareness of the
// WebGL scene's depth. To let a TV panel sit "inside" the 3D world — hidden
// behind a wave crest, a loaded model, anything nearer the camera, and
// revealed again once nothing is in front of it — each panel gets an
// invisible stand-in mesh in the *main* WebGL scene, matching its transform
// every frame. The stand-in writes depth but never color (colorWrite:
// false), so it doesn't paint anything itself, but it does win or lose the
// depth test against every other WebGL object at that position. Where nearer
// WebGL geometry exists, it draws over the stand-in normally, opaquely
// hiding the CSS3D panel beneath (the CSS3D layer is composited behind the
// WebGL canvas, whose alpha=0 clear lets it show through only where nothing
// opaque was drawn). Where nothing is nearer, the stand-in "claims" that
// depth so nothing farther gets drawn there either, leaving that patch of
// the canvas transparent and revealing the panel.
// Shared across every panel of a given device kind — colorWrite:false means
// no instance ever needs its own material state (no color, no per-panel
// uniforms), and the geometry only depends on that device's fixed footprint.
const occluderGeometries: Record<DeviceKind, THREE.PlaneGeometry> = {
  tv: new THREE.PlaneGeometry(SIZES.tv.w, SIZES.tv.h),
  mobile: new THREE.PlaneGeometry(SIZES.mobile.w, SIZES.mobile.h),
};
const occluderMaterial = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
  depthTest: true,
  fog: false,
});

// --- 3D transform gizmo --------------------------------------------------
// A real in-scene gizmo attached to each panel's pivot while in edit mode —
// three colored arrows for axis-constrained move, a center sphere for free
// move, three rings for axis-constrained rotate, and a cube for uniform
// scale — the same visual language as Blender/Unity/Maya's move/rotate/
// scale handles, raycasted like any other 3D object rather than flat DOM
// icons. Built once at a nominal "1 local unit" size (arrow tip radius ~0.8)
// and shared across every panel; each panel gets its own THREE.Group whose
// position and *uniform* scale are recomputed every frame (see render())
// so the gizmo reads as a constant on-screen size regardless of camera
// distance or how large/small the panel itself is scaled.
// Depth-test is deliberately off and renderOrder deliberately high so the
// gizmo always draws on top, even over an occluded (hidden-behind-geometry)
// panel — while editing, you still need to see and grab the handle.
const GIZMO_AXIS_COLOR = { x: 0xe5484d, y: 0x30a46c, z: 0x3b82f6 } as const;
const GIZMO_NEUTRAL_COLOR = 0xf4f4f5;
const GIZMO_PIXEL_SIZE = 130;
const GIZMO_RENDER_ORDER = 10000;
const GIZMO_AXIS_UNIT_VEC = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
} as const;
// An axis arrow pointing (nearly) straight at/away from the camera
// foreshortens to an invisible dot on screen — and, unlike the X/Y arrows,
// sits *on* the ray from the camera to the free-move sphere behind it
// (the gap in gizmoShaftGeometry only clears a *perpendicular* overlap, not
// one collinear with the view ray). Past this dot-product threshold, hide
// that arrow's meshes each frame so it can't silently steal drags meant for
// the sphere while contributing nothing visible anyway.
const GIZMO_FORESHORTEN_HIDE_DOT = 0.95;

// Shafts start with a gap from the origin (0.15, not 0) rather than
// meeting it exactly — without that gap, a panel that faces the camera
// (the common case; new panels always spawn facing the viewer) puts the Z
// arrow's shaft running straight along the view ray, right through the
// free-move sphere at the center, so a raycast at dead-center can hit the
// shaft instead of the sphere. Real DCC-tool gizmos leave the same gap for
// the same reason.
const gizmoShaftGeometry = new THREE.CylinderGeometry(0.016, 0.016, 0.45, 10);
gizmoShaftGeometry.translate(0, 0.375, 0);
const gizmoHeadGeometry = new THREE.ConeGeometry(0.055, 0.2, 14);
gizmoHeadGeometry.translate(0, 0.7, 0);
const gizmoRingGeometry = new THREE.TorusGeometry(0.55, 0.022, 8, 48);
const gizmoScaleGeometry = new THREE.BoxGeometry(0.11, 0.11, 0.11);
const gizmoFreeGeometry = new THREE.SphereGeometry(0.085, 14, 10);

function makeGizmoMaterial(color: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    transparent: opacity < 1,
    opacity,
    fog: false,
  });
}

const gizmoMaterials = {
  x: makeGizmoMaterial(GIZMO_AXIS_COLOR.x),
  y: makeGizmoMaterial(GIZMO_AXIS_COLOR.y),
  z: makeGizmoMaterial(GIZMO_AXIS_COLOR.z),
  neutral: makeGizmoMaterial(GIZMO_NEUTRAL_COLOR, 0.85),
};

type GizmoHitKind = "axis" | "ring" | "scale" | "free";
type GizmoHitInfo = { entryId: string; kind: GizmoHitKind; axis?: "x" | "y" | "z" };

// Builds one panel's gizmo group and registers its interactive meshes into
// `hitMap` (keyed by mesh, so a raycast hit resolves straight back to which
// handle was grabbed). Geometries/materials above are shared across every
// panel; only each mesh's position/rotation within the group differs.
function buildGizmo(entryId: string, hitMap: Map<THREE.Object3D, GizmoHitInfo>): THREE.Group {
  const group = new THREE.Group();

  const addMesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.MeshBasicMaterial,
    info: GizmoHitInfo,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = GIZMO_RENDER_ORDER;
    hitMap.set(mesh, info);
    group.add(mesh);
    return mesh;
  };

  // Axis arrows: geometry points along +Y by default; rotate into +X/+Z.
  const axisRotations: Record<"x" | "y" | "z", THREE.Euler> = {
    x: new THREE.Euler(0, 0, -Math.PI / 2),
    y: new THREE.Euler(0, 0, 0),
    z: new THREE.Euler(Math.PI / 2, 0, 0),
  };
  (["x", "y", "z"] as const).forEach((axis) => {
    const shaft = addMesh(gizmoShaftGeometry, gizmoMaterials[axis], {
      entryId,
      kind: "axis",
      axis,
    });
    const head = addMesh(gizmoHeadGeometry, gizmoMaterials[axis], { entryId, kind: "axis", axis });
    shaft.rotation.copy(axisRotations[axis]);
    head.rotation.copy(axisRotations[axis]);
  });

  // Rotation rings: geometry lies flat in the XY plane (hole along +Z) by
  // default; rotate so the ring's hole points along the axis it rotates.
  const ringRotations: Record<"x" | "y" | "z", THREE.Euler> = {
    x: new THREE.Euler(0, Math.PI / 2, 0),
    y: new THREE.Euler(Math.PI / 2, 0, 0),
    z: new THREE.Euler(0, 0, 0),
  };
  (["x", "y", "z"] as const).forEach((axis) => {
    const ring = addMesh(gizmoRingGeometry, gizmoMaterials[axis], { entryId, kind: "ring", axis });
    ring.rotation.copy(ringRotations[axis]);
  });

  // Uniform scale handle, offset along the diagonal so it doesn't overlap
  // the free-move sphere at the origin.
  const scaleHandle = addMesh(gizmoScaleGeometry, gizmoMaterials.neutral, {
    entryId,
    kind: "scale",
  });
  scaleHandle.position.set(0.24, 0.24, 0.24);

  // Free (unconstrained) move handle at the pivot itself.
  addMesh(gizmoFreeGeometry, gizmoMaterials.neutral, { entryId, kind: "free" });

  return group;
}

// Manages an arbitrary number of "TV apparatus" panels rendered via
// CSS3DRenderer alongside the main WebGLRenderer/scene, sharing the same
// camera. Each panel is a plain DOM element (title bar with URL input, a
// screen area, and a move/rotate/scale toolbar) wrapped in a CSS3DObject,
// manipulated via pointer events so mouse and touch work identically, plus
// an in-scene 3D gizmo for the same manipulation (see buildGizmo). URLs can
// be set directly on a panel or "cast" to it from elsewhere (see castTo) —
// casting is the primary way panels get content; see routes/index.tsx's
// Cast overlay. State is persisted to localStorage on every change so
// panels survive a reload.
//
// Each panel's *actual* iframe does not live inside the CSS3D-rendered
// panel at all — see the liveLayer field and updateLiveIframes() below for
// why: real clicks/touches never reach an iframe nested under a 3D CSS
// transform (setupPointerRedirect's synthetic redirect fixes this for
// plain elements like buttons and inputs, but a synthetic event dispatched
// on an <iframe> tag can never be delivered into its cross-origin content —
// only the browser's own native, trusted hit-test can do that, and it
// reliably resolves to the WebGL canvas instead of the CSS3D content on
// top of it for this kind of deeply-3D-transformed layout, confirmed via
// document.elementFromPoint even with pointer-events set correctly). The
// fix is to keep the *real* iframe in an ordinary, non-3D-transformed
// overlay layer, continuously repositioned in plain 2D screen coordinates
// to match wherever the panel's screen area currently projects to — a
// normal 2D-positioned iframe hit-tests correctly on its own.
export class CSS3DTVManager {
  private renderer: CSS3DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  // The main WebGL scene — only used to hold each panel's occluder mesh
  // (see occluderGeometries above) and gizmo group (see buildGizmo), never
  // rendered by this class itself.
  private mainScene: THREE.Scene;
  // The element the CSS3D root is actually attached to (the mount container's
  // *parent* — see the constructor for why), kept for cleanup in dispose().
  private mountHost: HTMLElement;
  // Plain, non-3D-transformed overlay holding every panel's *real* iframe —
  // see the class comment above and updateLiveIframes() for why. Sits above
  // the WebGL canvas but below the HUD (see its z-index in the constructor).
  private liveLayer: HTMLDivElement;
  // Dedicated to updateLiveIframes()'s occlusion check, separate from the
  // gizmo's `raycaster` field purely so the two don't share mutable ray
  // state across what are, in practice, two independent per-frame uses.
  private occlusionRaycaster = new THREE.Raycaster();
  private entries = new Map<string, TVEntry>();
  private saveTimer: number | null = null;
  // Real pointer input (confirmed via CDP-level touch dispatch and real
  // mouse events, not just synthetic PointerEvents) resolves its target to
  // the WebGL canvas instead of the CSS3D panel actually rendered on top of
  // it — a browser hit-testing gap for content behind nested 3D CSS
  // transforms, for every pointer type. setupPointerRedirect works around it
  // by finding the intended element ourselves via getBoundingClientRect()
  // (always accurate — it's only the hit-test that isn't) and re-dispatching
  // the event there. Keyed by pointerId so a drag or multi-touch gesture
  // keeps hitting the same element for its duration.
  private pointerTargets = new Map<number, { el: HTMLElement; downX: number; downY: number }>();
  private disposePointerRedirect: (() => void) | null = null;
  // Whether the app's global edit mode is active — see setEditMode.
  private editMode = false;

  // 3D transform gizmo — only shown/interactive in edit mode (manipulating
  // the frozen wave/camera precisely is the whole point of edit mode; see
  // setEditMode, which toggles both this and the dev-only DOM chrome via the
  // shared `editMode` flag above). gizmoHitMap resolves a raycast hit
  // straight back to which panel and which handle was grabbed.
  private gizmoHitMap = new Map<THREE.Object3D, GizmoHitInfo>();
  private raycaster = new THREE.Raycaster();
  private gizmoDrag: {
    pointerId: number;
    entry: TVEntry;
    kind: GizmoHitKind;
    axis?: "x" | "y" | "z";
    startX: number;
    startY: number;
    startPos: THREE.Vector3;
    startScale: number;
    startRotX: number;
    startRotY: number;
    startRotZ: number;
    unitsPerPixel: number;
    right: THREE.Vector3;
    up: THREE.Vector3;
    screenDir: THREE.Vector2;
  } | null = null;
  private disposeGizmoInteraction: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    camera: THREE.PerspectiveCamera,
    mainScene: THREE.Scene,
    width: number,
    height: number,
  ) {
    ensureStyles();
    this.camera = camera;
    this.mainScene = mainScene;

    this.renderer = new CSS3DRenderer();
    this.renderer.domElement.style.position = "absolute";
    this.renderer.domElement.style.top = "0";
    this.renderer.domElement.style.left = "0";
    this.renderer.domElement.style.pointerEvents = "none";
    this.renderer.setSize(width, height);
    // Attached as a *sibling* of `container` (the WebGL mount div) rather
    // than a child of it. `container` carries `touch-action: none` to block
    // the browser's native pinch-zoom over the 3D view/joysticks, and touch-
    // action restrictions cascade to descendants with no way for a child to
    // opt back out (see the touch-action rules on .aqf-tv-panel below). Left
    // as a descendant, every TV panel's iframe would inherit that same
    // blanket restriction, permanently blocking real single-finger touch
    // (scrolling, tapping links) from ever reaching the embedded page —
    // and disabling default touch handling on a nested cross-origin iframe
    // sitting under a 3D-transformed ancestor is a known crash vector in
    // mobile WebKit. Being a sibling escapes that restriction entirely, so
    // each panel's own CSS controls touch-action precisely instead.
    // Inserted *before* `container` in their shared parent so the WebGL
    // canvas inside `container` still paints over this layer wherever it
    // draws anything opaque (the occluder-mesh technique above), and lets it
    // show through wherever it doesn't.
    const host = container.parentElement ?? container;
    this.mountHost = host;
    host.insertBefore(this.renderer.domElement, container);

    // See the class comment above — each panel's real iframe lives here,
    // not inside the CSS3D tree. Appended *after* everything else in `host`
    // so it paints on top of the WebGL canvas (position:fixed, not nested
    // under any 3D transform, so it hit-tests correctly on its own); a
    // z-index still keeps it below the HUD (settings/phone overlays etc.),
    // which uses z-10 and up.
    this.liveLayer = document.createElement("div");
    this.liveLayer.style.position = "fixed";
    this.liveLayer.style.inset = "0";
    this.liveLayer.style.zIndex = "5";
    this.liveLayer.style.pointerEvents = "none";
    host.appendChild(this.liveLayer);

    // Registered before setupPointerRedirect so a gizmo-handle hit is seen
    // (and can fully swallow the event) before the DOM hit-test redirect or
    // anything else — same-target capture-phase listeners fire in
    // registration order.
    this.setupGizmoInteraction();
    this.setupPointerRedirect();

    for (const state of loadTVs()) this.createEntry(state);
  }

  setSize(width: number, height: number) {
    this.renderer.setSize(width, height);
  }

  // A CSS3DObject's on-screen pixel size depends only on the renderer's
  // *height* and the camera's vertical FOV — never its width, since that's
  // how perspective projection works. That means a fixed world-space size
  // that looks reasonable on a wide desktop screen renders at the *same*
  // pixel size on a narrow portrait phone, easily overflowing the screen's
  // width entirely (pushing the title bar, toolbar, and buttons off both
  // edges — unreachable, not just small). This computes the scale that
  // makes the panel's width equal to `fraction` of the *smaller* viewport
  // dimension, so it always fits regardless of aspect ratio.
  private fitScaleForViewport(distance: number, fraction: number, kind: DeviceKind): number {
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const size = this.renderer.getSize();
    const unitsPerPixel = (2 * distance * Math.tan(fovRad / 2)) / Math.max(1, size.height);
    const targetPx = Math.min(size.width, size.height) * fraction;
    return clamp((targetPx * unitsPerPixel) / SIZES[kind].w, MIN_SCALE, MAX_SCALE);
  }

  // World units per screen pixel at a given distance from the camera —
  // shared by the viewport-fit sizing, the drag handlers' screen-to-world
  // deltas, and the gizmo's constant-on-screen-size scaling below.
  private unitsPerPixelAt(distance: number): number {
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const size = this.renderer.getSize();
    return (2 * distance * Math.tan(fovRad / 2)) / Math.max(1, size.height);
  }

  private lastCssRenderTime = 0;
  // CSS3DRenderer writes a fresh `transform: matrix3d(...)` to every panel's
  // DOM element on each render() call, which forces the browser to
  // recomposite — and, for a cross-origin <iframe> that isn't already its
  // own layer, repaint — the *entire embedded page* underneath, including
  // whatever that page's own scripts/video/images are doing. Doing this at a
  // full 60fps was enough to crash the tab's renderer process right as a
  // real webpage finished loading into a panel, before any further touch —
  // capping it to ~30fps roughly halves that repaint cost with no visible
  // difference for panels drifting slowly with the ocean/camera.
  private static readonly CSS_RENDER_MIN_INTERVAL_MS = 1000 / 30;

  // Must run before the main WebGLRenderer's own render(scene, camera) call
  // so the occluders' synced transforms are in place when it draws.
  render() {
    // Cheap (WebGL-only, no DOM/repaint cost) — kept at full frame rate so
    // depth occlusion stays accurate every frame regardless of the CSS3D
    // throttle below.
    for (const entry of this.entries.values()) {
      entry.occluder.position.copy(entry.object.position);
      entry.occluder.quaternion.copy(entry.object.quaternion);
      entry.occluder.scale.copy(entry.object.scale);

      if (entry.gizmoGroup.visible) {
        entry.gizmoGroup.position.copy(entry.object.position);
        const dist = Math.max(0.001, entry.object.position.distanceTo(this.camera.position));
        entry.gizmoGroup.scale.setScalar(this.unitsPerPixelAt(dist) * GIZMO_PIXEL_SIZE);

        const viewDir = entry.object.position.clone().sub(this.camera.position).normalize();
        for (const child of entry.gizmoGroup.children) {
          const info = this.gizmoHitMap.get(child);
          if (info?.kind === "axis" && info.axis) {
            child.visible =
              Math.abs(GIZMO_AXIS_UNIT_VEC[info.axis].dot(viewDir)) < GIZMO_FORESHORTEN_HIDE_DOT;
          }
        }
      }
    }

    const now = performance.now();
    if (now - this.lastCssRenderTime < CSS3DTVManager.CSS_RENDER_MIN_INTERVAL_MS) return;
    this.lastCssRenderTime = now;
    this.renderer.render(this.scene, this.camera);
    // screenEl's on-screen rect only actually changes when the CSS3D render
    // above writes a fresh matrix3d transform, so there's no point recomputing
    // this more often than that — same throttle, same reasoning.
    this.updateLiveIframes();
  }

  // Repositions each panel's real iframe (see liveLayer/class comment above)
  // to match wherever its CSS3D-rendered screen currently projects to
  // on-screen, and hides it when there's nothing to show, edit mode is
  // active (so it can't steal clicks meant for the gizmo/toolbar), it's
  // off-screen, or something nearer occludes it — a plain 2D-positioned
  // iframe has no innate notion of the WebGL scene's depth, unlike the
  // occluder mesh it's meant to visually match.
  private updateLiveIframes() {
    const size = this.renderer.getSize();
    for (const entry of this.entries.values()) {
      if (!entry.state.url) continue; // already display:none via applyUrl
      if (this.editMode) {
        entry.iframe.style.visibility = "hidden";
        continue;
      }

      const rect = entry.screenEl.getBoundingClientRect();
      // CSS3DRenderer's perspective divide degenerates as a panel crosses
      // behind the camera or right through the near plane — guard against
      // the resulting NaN/Infinity/absurd values rather than parking a
      // giant stray iframe over the whole page.
      if (
        !Number.isFinite(rect.left) ||
        !Number.isFinite(rect.top) ||
        !Number.isFinite(rect.width) ||
        !Number.isFinite(rect.height) ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.width > 20000 ||
        rect.height > 20000
      ) {
        entry.iframe.style.visibility = "hidden";
        continue;
      }

      if (
        rect.right <= 0 ||
        rect.bottom <= 0 ||
        rect.left >= size.width ||
        rect.top >= size.height
      ) {
        entry.iframe.style.visibility = "hidden";
        continue;
      }

      // Occlusion: cast from the camera toward the panel and stop the ray
      // just short of it — shortened by an epsilon scaled to the panel's own
      // world-space width, so the ray naturally clears the panel's own
      // occluder/gizmo meshes without needing to filter them out explicitly.
      // Any *other* hit within that shortened range means something nearer
      // is blocking the panel.
      const camPos = this.camera.position;
      const toPanel = entry.object.position.clone().sub(camPos);
      const distance = toPanel.length();
      const epsilon = Math.max(0.05, entry.object.scale.x * SIZES[entry.state.device].w * 0.5);
      let occluded = false;
      if (distance > epsilon) {
        this.occlusionRaycaster.set(camPos, toPanel.normalize());
        this.occlusionRaycaster.near = 0.01;
        this.occlusionRaycaster.far = distance - epsilon;
        occluded =
          this.occlusionRaycaster.intersectObjects(this.mainScene.children, true).length > 0;
      }
      if (occluded) {
        entry.iframe.style.visibility = "hidden";
        continue;
      }

      entry.iframe.style.visibility = "visible";
      entry.iframe.style.left = `${rect.left}px`;
      entry.iframe.style.top = `${rect.top}px`;
      entry.iframe.style.width = `${rect.width}px`;
      entry.iframe.style.height = `${rect.height}px`;
    }
  }

  count(): number {
    return this.entries.size;
  }

  // Tears down every current panel (3D object, occluder, gizmo, and live
  // overlay iframe — see removeEntry) in one go, e.g. for a "remove all
  // screens" control. Persists once at the end rather than once per panel.
  removeAll(): void {
    for (const id of Array.from(this.entries.keys())) this.removeEntry(id, false);
    this.persist();
  }

  // Snapshot of every current panel, for a "cast to an existing display"
  // picker (see routes/index.tsx) to list — deliberately plain data, not a
  // live-bound reference, since this class has no subscription mechanism.
  listEntries(): { id: string; url: string; device: DeviceKind }[] {
    return Array.from(this.entries.values()).map((e) => ({
      id: e.state.id,
      url: e.state.url,
      device: e.state.device,
    }));
  }

  // Toggles the dev-only placement chrome (DOM toolbar, resize corner, pivot
  // dot) and the in-scene 3D transform gizmo (see buildGizmo) on every panel
  // — both normally hidden so a panel is nothing but its title bar and
  // screen, revealed only while the caller's edit mode (which also freezes
  // wave/camera physics) is active.
  setEditMode(active: boolean): void {
    this.editMode = active;
    for (const entry of this.entries.values()) {
      entry.object.element.classList.toggle("aqf-edit-mode", active);
      entry.gizmoGroup.visible = active;
    }
  }

  // Spawns a new device (smart TV or mobile) a fixed distance in front of
  // wherever the camera is currently looking, facing back toward it, loaded
  // with `url` if given (the normal path — see routes/index.tsx's Cast
  // overlay, which always asks for a URL before creating a display). A "tv"
  // spawns as a cinema-scale screen (see CINEMA_DISTANCE/CINEMA_FRACTION) —
  // the default and by far the most common case, since it's the only one the
  // Cast overlay actually labels "Smart TV" — while "mobile" keeps the older,
  // phone-scale SPAWN_DISTANCE/0.6 sizing.
  addTV(kind: DeviceKind = "tv", url = ""): void {
    const distance = kind === "tv" ? CINEMA_DISTANCE : SPAWN_DISTANCE;

    // Use the camera's full 3D look direction (including pitch) so the panel
    // lands exactly in the center of the current view, not just level with
    // eye height — otherwise looking down at the water places new panels
    // above where the user is actually looking.
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();

    const pos = this.camera.position.clone().addScaledVector(dir, distance);

    // The panel's facing only follows the camera's horizontal yaw, so it
    // stays upright (not tilted to match pitch) while still facing the viewer.
    const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
    if (flatDir.lengthSq() < 1e-6) flatDir.set(0, 0, -1);
    flatDir.normalize();
    const rotY = Math.atan2(-flatDir.x, -flatDir.z);

    const state: TVState = {
      id: makeId(),
      url: "",
      x: pos.x,
      // No floor on y: pos already lies exactly along the camera's view
      // direction (including pitch), matching x/z — clamping only this axis
      // would shift the panel away from view center whenever the camera
      // looks down enough that the natural y comes out below the floor,
      // which is routine in this app (the default view leans toward the
      // water) and was pushing new panels above the visible frame.
      y: pos.y,
      z: pos.z,
      rotX: 0,
      rotY,
      rotZ: 0,
      scale: this.fitScaleForViewport(distance, kind === "tv" ? CINEMA_FRACTION : 0.6, kind),
      device: kind,
    };
    const entry = this.createEntry(state);
    if (url.trim()) this.applyUrl(entry, url, false);
    this.persist();
  }

  // Loads `url` into an existing panel by id — the "cast to an existing
  // display" half of routes/index.tsx's Cast overlay.
  castTo(id: string, url: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.applyUrl(entry, url, true);
  }

  dispose() {
    if (this.saveTimer != null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.disposePointerRedirect?.();
    this.disposePointerRedirect = null;
    this.disposeGizmoInteraction?.();
    this.disposeGizmoInteraction = null;
    for (const id of Array.from(this.entries.keys())) this.removeEntry(id, false);
    if (this.renderer.domElement.parentNode === this.mountHost) {
      this.mountHost.removeChild(this.renderer.domElement);
    }
    if (this.liveLayer.parentNode === this.mountHost) {
      this.mountHost.removeChild(this.liveLayer);
    }
  }

  // Raycasts a gizmo handle under a real screen point and drives the
  // matching drag (axis-constrained move, free move, axis-constrained
  // rotate, or uniform scale) — the 3D counterpart of bindAxisDrag/
  // bindFreeDrag/bindRotate/bindResize below, driven by THREE.Raycaster hits
  // against real meshes in the main scene instead of DOM pointerdown targets
  // (a gizmo mesh isn't a DOM element, so it can't receive pointer events or
  // pointer capture the way the toolbar's handles do). Registered before
  // setupPointerRedirect in the constructor and, on a hit, calls
  // stopImmediatePropagation() so the same event can't also be reinterpreted
  // by the DOM hit-test redirect or anything else listening on window.
  private setupGizmoInteraction() {
    const ndcFromClient = (clientX: number, clientY: number) => {
      const size = this.renderer.getSize();
      return new THREE.Vector2(
        (clientX / Math.max(1, size.width)) * 2 - 1,
        -(clientY / Math.max(1, size.height)) * 2 + 1,
      );
    };

    const onDown = (ev: PointerEvent) => {
      if (!this.editMode || this.gizmoDrag) return;
      this.raycaster.setFromCamera(ndcFromClient(ev.clientX, ev.clientY), this.camera);
      const meshes = Array.from(this.gizmoHitMap.keys()).filter((m) => m.visible);
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length === 0) return;
      // The free-move sphere sits at every panel's exact pivot, which can
      // geometrically coincide with an edge-on rotation ring or a
      // foreshortened axis arrow when the panel roughly faces the camera —
      // prefer the sphere over any other coincidental hit at the same
      // point, since grabbing the exact center should always mean "move
      // freely," not whichever ring or arrow happens to pass through it.
      const freeHit = hits.find((h) => this.gizmoHitMap.get(h.object)?.kind === "free");
      const hit = freeHit ?? hits[0];
      const info = this.gizmoHitMap.get(hit.object);
      const entry = info && this.entries.get(info.entryId);
      if (!info || !entry) return;

      ev.preventDefault();
      ev.stopImmediatePropagation();

      const startPos = entry.object.position.clone();
      const { unitsPerPixel, right, up } = this.cameraPlaneBasis(startPos);

      // Same screen-projection trick as bindAxisDrag: project the axis into
      // screen space so dragging exactly along the arrow's on-screen
      // direction gives 1:1 motion.
      let screenDir = new THREE.Vector2(1, 0);
      if (info.kind === "axis" && info.axis) {
        const axisVec = new THREE.Vector3(
          info.axis === "x" ? 1 : 0,
          info.axis === "y" ? 1 : 0,
          info.axis === "z" ? 1 : 0,
        );
        const size = this.renderer.getSize();
        const p0 = startPos.clone().project(this.camera);
        const p1 = startPos.clone().addScaledVector(axisVec, 0.5).project(this.camera);
        screenDir = new THREE.Vector2(
          (p1.x - p0.x) * (size.width / 2),
          -(p1.y - p0.y) * (size.height / 2),
        );
        if (screenDir.lengthSq() < 1e-6) screenDir.set(1, 0);
        screenDir.normalize();
      }

      this.gizmoDrag = {
        pointerId: ev.pointerId,
        entry,
        kind: info.kind,
        axis: info.axis,
        startX: ev.clientX,
        startY: ev.clientY,
        startPos,
        startScale: entry.object.scale.x,
        startRotX: entry.object.rotation.x,
        startRotY: entry.object.rotation.y,
        startRotZ: entry.object.rotation.z,
        unitsPerPixel,
        right,
        up,
        screenDir,
      };
    };

    const onMove = (ev: PointerEvent) => {
      const drag = this.gizmoDrag;
      if (!drag || drag.pointerId !== ev.pointerId) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();

      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      const { entry } = drag;

      if (drag.kind === "free") {
        const next = drag.startPos
          .clone()
          .addScaledVector(drag.right, dx * drag.unitsPerPixel)
          .addScaledVector(drag.up, -dy * drag.unitsPerPixel);
        entry.object.position.copy(next);
        entry.state.x = next.x;
        entry.state.y = next.y;
        entry.state.z = next.z;
      } else if (drag.kind === "axis" && drag.axis) {
        const axisVec = new THREE.Vector3(
          drag.axis === "x" ? 1 : 0,
          drag.axis === "y" ? 1 : 0,
          drag.axis === "z" ? 1 : 0,
        );
        const along = dx * drag.screenDir.x + dy * drag.screenDir.y;
        const next = drag.startPos.clone().addScaledVector(axisVec, along * drag.unitsPerPixel);
        entry.object.position.copy(next);
        entry.state.x = next.x;
        entry.state.y = next.y;
        entry.state.z = next.z;
      } else if (drag.kind === "ring") {
        // Horizontal drag yaws/rolls, vertical drag tilts — same per-axis
        // feel as the toolbar's rotate handle, just split one axis per ring
        // instead of one handle covering X and Y together.
        if (drag.axis === "x") {
          const rotX = clamp(drag.startRotX - dy * 0.012, -1.2, 1.2);
          entry.object.rotation.x = rotX;
          entry.state.rotX = rotX;
        } else if (drag.axis === "y") {
          const rotY = drag.startRotY + dx * 0.012;
          entry.object.rotation.y = rotY;
          entry.state.rotY = rotY;
        } else if (drag.axis === "z") {
          const rotZ = drag.startRotZ + dx * 0.012;
          entry.object.rotation.z = rotZ;
          entry.state.rotZ = rotZ;
        }
      } else if (drag.kind === "scale") {
        const delta = dx + dy;
        const next = clamp(drag.startScale * (1 + delta * 0.003), MIN_SCALE, MAX_SCALE);
        entry.object.scale.setScalar(next);
        entry.state.scale = next;
      }
      this.schedulePersist();
    };

    const onUp = (ev: PointerEvent) => {
      if (!this.gizmoDrag || this.gizmoDrag.pointerId !== ev.pointerId) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      this.gizmoDrag = null;
      this.persist();
    };

    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);

    this.disposeGizmoInteraction = () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    };
  }

  // Finds the most specific interactive element under a real screen point by
  // checking actual layout rects (always accurate) instead of relying on the
  // browser's touch hit-test (which isn't, for this content — see
  // pointerTargets above). Checks every panel's hitTargets in their declared
  // most-specific-first order.
  private findPointerTarget(x: number, y: number): HTMLElement | null {
    for (const entry of this.entries.values()) {
      for (const el of entry.hitTargets) {
        const rect = el.getBoundingClientRect();
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
          return el;
        }
      }
    }
    return null;
  }

  private setupPointerRedirect() {
    // The re-dispatched event bubbles (needed so ancestor listeners, like the
    // two-finger gesture on the panel root, still see it) all the way back up
    // to these same capture-phase window listeners — without this guard
    // they'd reprocess their own dispatch and recurse forever.
    const dispatchedByUs = new WeakSet<Event>();
    const TAP_SLOP_PX = 8;

    const dispatchPointer = (target: HTMLElement, ev: PointerEvent, type: string) => {
      const synthetic = new PointerEvent(type, {
        pointerId: ev.pointerId,
        pointerType: ev.pointerType,
        clientX: ev.clientX,
        clientY: ev.clientY,
        screenX: ev.screenX,
        screenY: ev.screenY,
        button: ev.button,
        buttons: ev.buttons,
        bubbles: true,
        cancelable: true,
      });
      dispatchedByUs.add(synthetic);
      target.dispatchEvent(synthetic);
    };

    const onDown = (ev: PointerEvent) => {
      if (dispatchedByUs.has(ev)) return;
      const target = this.findPointerTarget(ev.clientX, ev.clientY);
      if (!target) return;
      this.pointerTargets.set(ev.pointerId, { el: target, downX: ev.clientX, downY: ev.clientY });
      dispatchPointer(target, ev, "pointerdown");
    };
    const onMove = (ev: PointerEvent) => {
      if (dispatchedByUs.has(ev)) return;
      const tracked = this.pointerTargets.get(ev.pointerId);
      if (!tracked) return;
      dispatchPointer(tracked.el, ev, "pointermove");
    };
    const onUp = (ev: PointerEvent) => {
      if (dispatchedByUs.has(ev)) return;
      const tracked = this.pointerTargets.get(ev.pointerId);
      if (!tracked) return;
      dispatchPointer(tracked.el, ev, ev.type);
      // A real trusted tap gets an automatic touch-to-click synthesis from
      // the browser; a JS-dispatched pointerup does not, so buttons wired up
      // with onClick (delete, go) need it synthesized explicitly here —
      // only for a tap-like gesture (little movement), not after a drag.
      if (ev.type === "pointerup") {
        const dx = ev.clientX - tracked.downX;
        const dy = ev.clientY - tracked.downY;
        if (Math.hypot(dx, dy) <= TAP_SLOP_PX) {
          const clickEvent = new MouseEvent("click", {
            clientX: ev.clientX,
            clientY: ev.clientY,
            button: 0,
            bubbles: true,
            cancelable: true,
          });
          dispatchedByUs.add(clickEvent);
          tracked.el.dispatchEvent(clickEvent);

          // The browser's own touch gesture handling resets focus around
          // pointerup/click for a real touch, which stomps a focus() called
          // synchronously here — deferring one tick lets it happen after
          // that reset instead of before it.
          if (tracked.el instanceof HTMLInputElement) {
            const input = tracked.el;
            setTimeout(() => input.focus(), 0);
          }
        }
      }
      this.pointerTargets.delete(ev.pointerId);
    };

    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);

    this.disposePointerRedirect = () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    };
  }

  private persist() {
    if (typeof window === "undefined") return;
    try {
      const data = Array.from(this.entries.values()).map((e) => e.state);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* quota or privacy mode — ignore */
    }
  }

  private schedulePersist() {
    if (this.saveTimer != null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.persist();
    }, 250);
  }

  private removeEntry(id: string, persist = true) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.scene.remove(entry.object);
    this.mainScene.remove(entry.occluder);
    for (const mesh of entry.gizmoGroup.children) this.gizmoHitMap.delete(mesh);
    this.mainScene.remove(entry.gizmoGroup);
    // Lives in this.liveLayer, not under entry.object — removing the panel
    // from the scene above doesn't take this with it, and leaving it behind
    // would keep whatever it's loaded (e.g. a YouTube video) alive and
    // invisibly playing at its last on-screen position.
    entry.iframe.remove();
    this.entries.delete(id);
    if (persist) this.persist();
  }

  // Resolves `rawInput` (whatever was typed into the URL field, or a url
  // handed in directly from a cast action) into a real address, loads it
  // into the iframe (or shows the placeholder if empty), and updates the
  // title bar's own field to match.
  private applyUrl(entry: TVEntry, rawInput: string, persistNow: boolean) {
    const address = resolveAddress(rawInput);
    entry.state.url = address;
    if (entry.urlInput.value !== address) entry.urlInput.value = address;
    if (!address) {
      entry.iframe.style.display = "none";
      entry.iframe.src = "";
      entry.placeholder.style.display = "flex";
    } else {
      const embed = toEmbedUrl(address);
      entry.placeholder.style.display = "none";
      entry.iframe.style.display = "block";
      if (entry.iframe.src !== embed) entry.iframe.src = embed;
    }
    if (persistNow) this.persist();
  }

  private createEntry(state: TVState): TVEntry {
    const size = SIZES[state.device];
    const el = document.createElement("div");
    el.className = this.editMode ? "aqf-tv-panel aqf-edit-mode" : "aqf-tv-panel";
    el.style.position = "relative";
    el.style.width = `${size.w}px`;
    el.style.height = `${size.h}px`;

    const titlebar = document.createElement("div");
    titlebar.className = "aqf-tv-titlebar";

    const urlInput = document.createElement("input");
    urlInput.className = "aqf-tv-url";
    urlInput.type = "text";
    urlInput.placeholder = "youtube.com/watch?v=... eller webbadress";
    urlInput.value = state.url;
    urlInput.autocomplete = "off";
    urlInput.spellcheck = false;

    const goBtn = document.createElement("button");
    goBtn.className = "aqf-tv-btn";
    goBtn.type = "button";
    goBtn.textContent = "↵";
    goBtn.title = "Ladda adress";

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "aqf-tv-btn";
    deleteBtn.type = "button";
    deleteBtn.textContent = "✕";
    deleteBtn.title = "Ta bort";

    titlebar.append(urlInput, goBtn, deleteBtn);

    // Dev-only placement chrome: free move, X/Y/Z axis-constrained move, and
    // pivot rotate — hidden unless edit mode is active (see .aqf-tv-toolbar
    // CSS above).
    const toolbar = document.createElement("div");
    toolbar.className = "aqf-tv-toolbar";

    const freeBtn = document.createElement("div");
    freeBtn.className = "aqf-tv-axis aqf-tv-axis-free";
    freeBtn.textContent = "✥";
    freeBtn.title = "Dra för att flytta fritt";

    const xBtn = document.createElement("div");
    xBtn.className = "aqf-tv-axis aqf-tv-axis-x";
    xBtn.textContent = "X";
    xBtn.title = "Dra för att flytta längs X-axeln";

    const yBtn = document.createElement("div");
    yBtn.className = "aqf-tv-axis aqf-tv-axis-y";
    yBtn.textContent = "Y";
    yBtn.title = "Dra för att flytta längs Y-axeln (höjd)";

    const zBtn = document.createElement("div");
    zBtn.className = "aqf-tv-axis aqf-tv-axis-z";
    zBtn.textContent = "Z";
    zBtn.title = "Dra för att flytta längs Z-axeln (djup)";

    const rotateBtn = document.createElement("div");
    rotateBtn.className = "aqf-tv-axis aqf-tv-axis-rot";
    rotateBtn.textContent = "⟳";
    rotateBtn.title = "Dra för att rotera kring pivot";

    toolbar.append(freeBtn, xBtn, yBtn, zBtn, rotateBtn);

    const screen = document.createElement("div");
    screen.className = "aqf-tv-screen";

    const placeholder = document.createElement("div");
    placeholder.className = "aqf-tv-placeholder";
    placeholder.textContent = "ANGE EN WEBBADRESS ELLER YOUTUBE-LÄNK";

    screen.append(placeholder);

    // The panel's *real* iframe — deliberately not a child of `screen` (see
    // the class comment up top and updateLiveIframes() below). Lives in
    // this.liveLayer instead, repositioned every frame to match wherever
    // `screen`'s CSS3D-rendered rect currently projects to on screen.
    const iframe = document.createElement("iframe");
    iframe.className = "aqf-tv-live-iframe";
    iframe.setAttribute(
      "allow",
      "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture",
    );
    iframe.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
    this.liveLayer.appendChild(iframe);

    const resize = document.createElement("div");
    resize.className = "aqf-tv-resize";

    const pivot = document.createElement("div");
    pivot.className = "aqf-tv-pivot";

    el.append(titlebar, toolbar, screen, resize, pivot);

    const object = new CSS3DObject(el);
    object.position.set(state.x, state.y, state.z);
    object.rotation.set(state.rotX, state.rotY, state.rotZ);
    object.scale.setScalar(state.scale);
    this.scene.add(object);

    // See occluderGeometries/occluderMaterial above — kept in sync with
    // `object`'s transform every frame in render().
    const occluder = new THREE.Mesh(occluderGeometries[state.device], occluderMaterial);
    occluder.position.copy(object.position);
    occluder.quaternion.copy(object.quaternion);
    occluder.scale.copy(object.scale);
    // colorWrite:false only *withholds* new color — it can't erase color
    // something else already painted there. So the occluder must claim its
    // depth before the sky/ocean/floor/other objects (default renderOrder 0)
    // ever get a chance to draw, or their color stays regardless of the
    // depth test outcome. Negative renderOrder draws first.
    occluder.renderOrder = -1000;
    this.mainScene.add(occluder);

    // See buildGizmo above — position/scale kept in sync with `object` every
    // frame in render(), visibility toggled by setEditMode.
    const gizmoGroup = buildGizmo(state.id, this.gizmoHitMap);
    gizmoGroup.visible = this.editMode;
    this.mainScene.add(gizmoGroup);

    // Most-specific-first: findPointerTarget returns the first rect match, so
    // small controls must be checked before the panel's own background.
    // `iframe` is deliberately absent — it's not part of the CSS3D tree
    // anymore (see the class comment up top), so this redirect system,
    // which only re-dispatches *synthetic* events onto elements in this
    // same document, has nothing useful to do with it; real clicks/touches
    // now reach it directly via updateLiveIframes()'s plain 2D overlay.
    const hitTargets = [
      urlInput,
      goBtn,
      deleteBtn,
      freeBtn,
      xBtn,
      yBtn,
      zBtn,
      rotateBtn,
      resize,
      placeholder,
      el,
    ];

    const entry: TVEntry = {
      state,
      object,
      urlInput,
      iframe,
      screenEl: screen,
      placeholder,
      hitTargets,
      occluder,
      gizmoGroup,
    };
    this.entries.set(state.id, entry);
    this.applyUrl(entry, state.url, false);

    const applyFromInput = () => this.applyUrl(entry, urlInput.value, true);
    goBtn.addEventListener("click", applyFromInput);
    urlInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        applyFromInput();
        urlInput.blur();
      }
    });
    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.removeEntry(state.id);
    });

    this.bindFreeDrag(freeBtn, entry);
    this.bindAxisDrag(xBtn, entry, new THREE.Vector3(1, 0, 0));
    this.bindAxisDrag(yBtn, entry, new THREE.Vector3(0, 1, 0));
    this.bindAxisDrag(zBtn, entry, new THREE.Vector3(0, 0, 1));
    this.bindRotate(rotateBtn, entry);
    this.bindResize(resize, entry);
    this.bindTwoFingerTransform(el, entry);

    return entry;
  }

  // Computes the camera-facing basis (screen right/up in world units per
  // pixel, at the object's current distance) used to translate a panel by a
  // 2D screen delta. Shared by the free-move drag and the two-finger gesture.
  private cameraPlaneBasis(objectPos: THREE.Vector3) {
    const dist = Math.max(0.001, objectPos.distanceTo(this.camera.position));
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const size = this.renderer.getSize();
    const unitsPerPixel = (2 * dist * Math.tan(fovRad / 2)) / Math.max(1, size.height);
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const back = new THREE.Vector3();
    this.camera.matrixWorld.extractBasis(right, up, back);
    return { unitsPerPixel, right, up };
  }

  // Single-pointer drag: translates the panel within the camera-facing plane
  // through its current position — unconstrained, "grab and move anywhere".
  private bindFreeDrag(handle: HTMLElement, entry: TVEntry) {
    handle.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        /* pointer not eligible for capture (e.g. synthetic events) — the
           listeners below are bound to this same element, so the drag still
           works as long as move/up events keep targeting it. */
      }

      const startX = ev.clientX;
      const startY = ev.clientY;
      const startPos = entry.object.position.clone();
      const { unitsPerPixel, right, up } = this.cameraPlaneBasis(startPos);

      const onMove = (mv: PointerEvent) => {
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        const next = startPos
          .clone()
          .addScaledVector(right, dx * unitsPerPixel)
          .addScaledVector(up, -dy * unitsPerPixel);
        entry.object.position.copy(next);
        entry.state.x = next.x;
        entry.state.y = next.y;
        entry.state.z = next.z;
        this.schedulePersist();
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        this.persist();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });
  }

  // Drag constrained to a single world axis — the same interaction a 3D
  // move-gizmo arrow gives you: the axis is projected into screen space, and
  // only the component of the pointer's motion along that projected
  // direction moves the object, so dragging exactly along the arrow's
  // on-screen direction gives 1:1 motion and dragging perpendicular to it
  // does nothing.
  private bindAxisDrag(handle: HTMLElement, entry: TVEntry, axis: THREE.Vector3) {
    handle.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        /* pointer not eligible for capture (e.g. synthetic events) — the
           listeners below are bound to this same element, so the drag still
           works as long as move/up events keep targeting it. */
      }

      const startX = ev.clientX;
      const startY = ev.clientY;
      const startPos = entry.object.position.clone();
      const dist = Math.max(0.001, startPos.distanceTo(this.camera.position));
      const fovRad = (this.camera.fov * Math.PI) / 180;
      const size = this.renderer.getSize();
      const unitsPerPixel = (2 * dist * Math.tan(fovRad / 2)) / Math.max(1, size.height);

      const p0 = startPos.clone().project(this.camera);
      const p1 = startPos.clone().addScaledVector(axis, 0.5).project(this.camera);
      const screenDir = new THREE.Vector2(
        (p1.x - p0.x) * (size.width / 2),
        -(p1.y - p0.y) * (size.height / 2),
      );
      if (screenDir.lengthSq() < 1e-6) screenDir.set(1, 0);
      screenDir.normalize();

      const onMove = (mv: PointerEvent) => {
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        const along = dx * screenDir.x + dy * screenDir.y;
        const next = startPos.clone().addScaledVector(axis, along * unitsPerPixel);
        entry.object.position.copy(next);
        entry.state.x = next.x;
        entry.state.y = next.y;
        entry.state.z = next.z;
        this.schedulePersist();
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        this.persist();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });
  }

  // Drag on the rotate handle: horizontal motion yaws the panel, vertical
  // motion tilts it — a single touch point covers both rotation axes.
  private bindRotate(handle: HTMLElement, entry: TVEntry) {
    handle.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        /* pointer not eligible for capture (e.g. synthetic events) — the
           listeners below are bound to this same element, so the drag still
           works as long as move/up events keep targeting it. */
      }

      const startX = ev.clientX;
      const startY = ev.clientY;
      const startRotY = entry.object.rotation.y;
      const startRotX = entry.object.rotation.x;

      const onMove = (mv: PointerEvent) => {
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        const rotY = startRotY + dx * 0.012;
        const rotX = clamp(startRotX - dy * 0.012, -1.2, 1.2);
        entry.object.rotation.y = rotY;
        entry.object.rotation.x = rotX;
        entry.state.rotY = rotY;
        entry.state.rotX = rotX;
        this.schedulePersist();
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        this.persist();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });
  }

  // Drag on the corner handle scales the panel uniformly (the DOM/iframe
  // itself stays at native resolution — only the CSS3DObject's scale changes).
  private bindResize(handle: HTMLElement, entry: TVEntry) {
    handle.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        /* pointer not eligible for capture (e.g. synthetic events) — the
           listeners below are bound to this same element, so the drag still
           works as long as move/up events keep targeting it. */
      }

      const startX = ev.clientX;
      const startY = ev.clientY;
      const startScale = entry.object.scale.x;

      const onMove = (mv: PointerEvent) => {
        const delta = mv.clientX - startX + (mv.clientY - startY);
        const next = clamp(startScale * (1 + delta * 0.003), MIN_SCALE, MAX_SCALE);
        entry.object.scale.setScalar(next);
        entry.state.scale = next;
        this.schedulePersist();
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        this.persist();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });
  }

  // Two-finger touch gesture on the panel itself, combining move + scale +
  // rotate into one natural motion: pan the midpoint to move, pinch to
  // resize, twist to rotate. This is the primary touch interaction for
  // moving/resizing a panel — the small single-pointer handles above are
  // precise but fiddly to hit on a real touchscreen, and a mouse can't
  // produce a second pointer anyway, so both schemes coexist rather than one
  // replacing the other. Bound on the whole panel root and relies on
  // bubbling, so it still sees pointer events that start on
  // .aqf-tv-screen/.aqf-tv-iframe even though that area carries no
  // touch-action restriction of its own — the two-finger case only calls
  // preventDefault() once a second pointer is down, by which point the
  // browser hasn't yet committed to any default single-finger behavior for
  // an untouched first touch, so a real single finger still reaches the
  // embedded page normally (tapping links, scrolling) instead of being
  // captured here.
  private bindTwoFingerTransform(el: HTMLElement, entry: TVEntry) {
    const pointers = new Map<number, { x: number; y: number }>();
    let gesture: {
      startMid: { x: number; y: number };
      startDist: number;
      startAngle: number;
      startPos: THREE.Vector3;
      startScale: number;
      startRotY: number;
      unitsPerPixel: number;
      right: THREE.Vector3;
      up: THREE.Vector3;
    } | null = null;

    const metrics = () => {
      const [a, b] = Array.from(pointers.values());
      return {
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        dist: Math.hypot(b.x - a.x, b.y - a.y),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    };

    const startGesture = () => {
      const { mid, dist, angle } = metrics();
      const startPos = entry.object.position.clone();
      const { unitsPerPixel, right, up } = this.cameraPlaneBasis(startPos);
      gesture = {
        startMid: mid,
        startDist: dist,
        startAngle: angle,
        startPos,
        startScale: entry.object.scale.x,
        startRotY: entry.object.rotation.y,
        unitsPerPixel,
        right,
        up,
      };
    };

    const endGesture = () => {
      if (gesture) this.persist();
      gesture = null;
    };

    el.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType !== "touch" && ev.pointerType !== "pen") return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 2) {
        ev.preventDefault();
        startGesture();
      } else if (pointers.size > 2) {
        // A third touch (e.g. resting a palm) shouldn't restart the gesture
        // mid-drag with a new, arbitrary pair — just ignore it.
        pointers.delete(ev.pointerId);
      }
    });

    el.addEventListener("pointermove", (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size !== 2 || !gesture) return;
      ev.preventDefault();

      const { mid, dist, angle } = metrics();
      const dx = mid.x - gesture.startMid.x;
      const dy = mid.y - gesture.startMid.y;
      const nextPos = gesture.startPos
        .clone()
        .addScaledVector(gesture.right, dx * gesture.unitsPerPixel)
        .addScaledVector(gesture.up, -dy * gesture.unitsPerPixel);
      entry.object.position.copy(nextPos);
      entry.state.x = nextPos.x;
      entry.state.y = nextPos.y;
      entry.state.z = nextPos.z;

      const scaleRatio = gesture.startDist > 1 ? dist / gesture.startDist : 1;
      const nextScale = clamp(gesture.startScale * scaleRatio, MIN_SCALE, MAX_SCALE);
      entry.object.scale.setScalar(nextScale);
      entry.state.scale = nextScale;

      const nextRotY = gesture.startRotY + (angle - gesture.startAngle);
      entry.object.rotation.y = nextRotY;
      entry.state.rotY = nextRotY;

      this.schedulePersist();
    });

    const onPointerEnd = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.delete(ev.pointerId);
      if (pointers.size < 2) endGesture();
    };
    el.addEventListener("pointerup", onPointerEnd);
    el.addEventListener("pointercancel", onPointerEnd);
  }
}
