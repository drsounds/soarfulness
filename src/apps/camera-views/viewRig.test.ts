import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import {
  AIM_BELOW_EYES,
  orbitOffset,
  sideDirection,
  ViewRig,
  yawOfForward,
  type EyePose,
} from "./viewRig";
import {
  newCamViewWindow,
  sanitizeCamViewMode,
  sanitizeCamViewWindows,
  type CamViewSpec,
} from "./settings";

const spec = (p: Partial<CamViewSpec>): CamViewSpec => ({
  mode: "orbit",
  angle: 0,
  distance: 3,
  height: 0.5,
  zoom: 20,
  zoomTime: 2,
  followLag: 0.6,
  followTurnLag: 1.2,
  followAimLag: 0.25,
  followLookAhead: 0.4,
  ...p,
});

const eyeAt = (x: number, y: number, z: number, yaw = 0): EyePose => {
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return { position: new THREE.Vector3(x, y, z), quaternion, yaw };
};

const out = () => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), focus: 0 });
const forwardOf = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);

describe("sides", () => {
  test("behind, left, front, right for a bather facing -z", () => {
    const v = (a: number) =>
      sideDirection(0, a)
        .toArray()
        .map((n) => Math.round(n * 1000) / 1000 || 0);
    expect(v(0)).toEqual([0, 0, 1]);
    expect(v(90)).toEqual([-1, 0, 0]);
    expect(v(180)).toEqual([0, 0, -1]);
    expect(v(270)).toEqual([1, 0, 0]);
  });
  test("turn with the bather", () => {
    // Facing +x (yaw -90°): behind is -x, left is -z.
    const yaw = -Math.PI / 2;
    expect(yawOfForward(new THREE.Vector3(1, 0, 0))).toBeCloseTo(yaw);
    expect(sideDirection(yaw, 0).x).toBeCloseTo(-1);
    expect(sideDirection(yaw, 90).z).toBeCloseTo(-1);
  });
  test("offset has the height", () => {
    const o = orbitOffset(0, 180, 4, 1);
    expect(o.z).toBeCloseTo(-4);
    expect(o.y).toBe(1);
  });
});

describe("ViewRig", () => {
  test("eye mode leaves the camera at the eyes", () => {
    const r = new ViewRig();
    const e = eyeAt(1, 2, 3, 0.4);
    const p = r.place(e, spec({ mode: "eye" }), 0.016, 0, out());
    expect(p.position.equals(e.position)).toBe(true);
    expect(p.focus).toBe(0);
  });
  test("front view looks back at the bather", () => {
    const r = new ViewRig();
    const p = r.place(eyeAt(0, 0, 0), spec({ angle: 180 }), 0.016, 0, out());
    expect(p.position.z).toBeCloseTo(-3);
    const f = forwardOf(p.quaternion);
    expect(f.z).toBeGreaterThan(0.9);
    expect(p.focus).toBeCloseTo(Math.hypot(3, 0.5 + AIM_BELOW_EYES));
  });
  test("fixed track doesn't zoom: stays at its spot and turns to the bather", () => {
    const r = new ViewRig();
    const s = spec({ mode: "fixedTrack", distance: 3, zoom: 20 });
    let p = r.place(eyeAt(0, 0, 0), s, 0.016, 0, out());
    expect(r.zooming).toBe(false);
    expect(p.position.z).toBeCloseTo(3);
    const spot = p.position.clone();
    // The bather swims away sideways: the camera stays, but turns to follow.
    p = r.place(eyeAt(10, 0, 0), s, 0.016, 0, out());
    expect(p.position.equals(spot)).toBe(true);
    expect(forwardOf(p.quaternion).x).toBeGreaterThan(0.3);
  });
  test("place again puts the fixed spot by the bather's new place", () => {
    const r = new ViewRig();
    const s = spec({ mode: "fixedTrack" });
    r.place(eyeAt(0, 0, 0), s, 0.016, 0, out());
    const p = r.place(eyeAt(50, 0, 0), s, 0.016, 1, out());
    expect(p.position.x).toBeCloseTo(50);
    expect(p.position.z).toBeCloseTo(3);
  });
  test("old zoom + track setting reads as fixed track", () => {
    expect(sanitizeCamViewMode("zoomTrack")).toBe("fixedTrack");
  });
  test("zoom freeze still zooms out", () => {
    const r = new ViewRig();
    const s = spec({ mode: "zoomFreeze", zoom: 20, zoomTime: 1 });
    r.place(eyeAt(0, 0, 0), s, 0.5, 0, out());
    expect(r.zooming).toBe(true);
    const p = r.place(eyeAt(0, 0, 0), s, 0.6, 0, out());
    expect(r.zooming).toBe(false);
    expect(p.position.z).toBeCloseTo(23);
  });
  test("freeze keeps the camera still while the bather moves", () => {
    const r = new ViewRig();
    const s = spec({ mode: "zoomFreeze", zoomTime: 0 });
    const a = r.place(eyeAt(0, 0, 0), s, 0.016, 0, out());
    const q = a.quaternion.clone();
    const b = r.place(eyeAt(10, 0, 5), s, 0.016, 0, out());
    expect(b.position.equals(a.position)).toBe(true);
    expect(b.quaternion.equals(q)).toBe(true);
  });
  test("zoom out again starts over from the bather's new place", () => {
    const r = new ViewRig();
    const s = spec({ mode: "zoomFreeze", zoomTime: 0 });
    r.place(eyeAt(0, 0, 0), s, 0.016, 0, out());
    const p = r.place(eyeAt(50, 0, 0), s, 0.016, 1, out());
    expect(p.position.x).toBeCloseTo(50);
  });
});

describe("soft follow", () => {
  const run = (r: ViewRig, s: CamViewSpec, from: number, to: number, speed: number) => {
    let p = out();
    for (let i = from; i < to; i++) p = r.place(eyeAt(i * speed * 0.02, 0, 0), s, 0.02, 0, out());
    return p;
  };
  test("starts at the spot and trails behind a moving bather, then settles", () => {
    const r = new ViewRig();
    const s = spec({ mode: "follow", angle: 0, distance: 3 });
    const p0 = r.place(eyeAt(0, 0, 0), s, 0.02, 0, out());
    expect(p0.position.z).toBeCloseTo(3);
    // Swim along +x at 5 m/s for a second: the camera lags behind in x.
    const p1 = run(r, s, 1, 50, 5);
    const bx = 49 * 5 * 0.02;
    expect(p1.position.x).toBeLessThan(bx - 0.5);
    expect(p1.position.x).toBeGreaterThan(0);
    // Stop: it catches up to the spot behind.
    let p = p1;
    for (let i = 0; i < 400; i++) p = r.place(eyeAt(bx, 0, 0), s, 0.02, 0, out());
    expect(p.position.x).toBeCloseTo(bx, 2);
    expect(p.position.z).toBeCloseTo(3, 2);
  });
  test("zero lag acts like the orbit view", () => {
    const r = new ViewRig();
    const s = spec({
      mode: "follow",
      followLag: 0,
      followTurnLag: 0,
      followAimLag: 0,
      followLookAhead: 0,
    });
    r.place(eyeAt(0, 0, 0), s, 0.02, 0, out());
    const p = r.place(eyeAt(4, 0, 0, Math.PI / 2), s, 0.02, 0, out());
    const o = new ViewRig().place(eyeAt(4, 0, 0, Math.PI / 2), spec({}), 0.02, 0, out());
    expect(p.position.distanceTo(o.position)).toBeLessThan(1e-6);
  });
  test("swings round slowly after a turn", () => {
    const r = new ViewRig();
    const s = spec({ mode: "follow", followLag: 0, followTurnLag: 1 });
    r.place(eyeAt(0, 0, 0, 0), s, 0.02, 0, out());
    const p = r.place(eyeAt(0, 0, 0, Math.PI / 2), s, 0.02, 0, out());
    // Still nearly behind the old heading (+z), not yet swung round to the new one.
    expect(p.position.z).toBeGreaterThan(2.9);
  });
});

describe("windows", () => {
  test("new windows get fresh ids and sides", () => {
    const a = newCamViewWindow([]);
    const b = newCamViewWindow([a]);
    expect(b.id).toBe(a.id + 1);
    expect(a.angle).toBe(180);
    expect(b.angle).toBe(90);
  });
  test("sanitize drops junk and keeps typed distances", () => {
    const w = sanitizeCamViewWindows([null, { id: 1, distance: 400, x: 5, w: 0.5 }, { id: 1 }]);
    expect(w.length).toBe(2);
    expect(w[0].distance).toBe(400);
    expect(w[0].x).toBe(0.5);
    expect(w[1].id).toBe(2);
    expect(w[1].followLag).toBe(0.6);
    expect(sanitizeCamViewWindows("x")).toEqual([]);
  });
});
