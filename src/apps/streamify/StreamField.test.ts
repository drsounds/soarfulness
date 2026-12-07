import { describe, expect, test } from "bun:test";
import { markerKind } from "./SceneFlowMarkers";
import { STREAMIFY_DEFAULTS } from "./settings";
import { StreamifyRuntime } from "./StreamifyRuntime";
import {
  easeYawToward,
  nearestWhirlpool,
  sampleStreams,
  streamWeight,
  whirlpoolProximity,
  whirlpoolVelocity,
  yawForDirection,
  WHIRLPOOL_PULL_SPEED,
  type StreamZone,
  type WhirlpoolZone,
} from "./StreamField";

const east: StreamZone = { cx: 0, cz: 0, dirX: 1, dirZ: 0, halfLen: 50, halfWid: 20 };
const wp: WhirlpoolZone = { cx: 100, cz: 0, radius: 20 };
const params = { pull: 1, reach: 3, spin: 1 };

describe("markerKind", () => {
  test("matches by name, whirlpool first, case-insensitive", () => {
    expect(markerKind("stream-2-stream.001")).toBe("stream");
    expect(markerKind("WhirlPool")).toBe("whirlpool");
    expect(markerKind("whirlpool-stream")).toBe("whirlpool");
    expect(markerKind("Plane")).toBeNull();
  });
});

describe("streams", () => {
  test("full strength anywhere inside, none beyond the reach", () => {
    expect(streamWeight(east, 0, 0)).toBe(1);
    expect(streamWeight(east, 49, 19)).toBe(1);
    expect(streamWeight(east, 500, 0)).toBe(0);
    expect(streamWeight(east, 0, 20 + 40)).toBe(0);
  });

  test("outside the arrow it still acts, weaker the further away", () => {
    const near = streamWeight(east, 50 + 10, 0, 40);
    const far = streamWeight(east, 50 + 30, 0, 40);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
    const s = sampleStreams([east], 0, 20 + 10, 40);
    expect(s.dirX).toBeCloseTo(1); // still flows along the arrow
    expect(s.weight).toBeGreaterThan(0);
  });

  test("a gap between two arrows is bridged by an interpolated path", () => {
    const a: StreamZone = { ...east, cx: -100, dirX: 1, dirZ: 0, halfLen: 20, halfWid: 10 };
    const b: StreamZone = { ...east, cx: 100, dirX: 0, dirZ: 1, halfLen: 10, halfWid: 20 };
    let prev = sampleStreams([a, b], -80, 0, 100);
    for (let x = -79; x <= 80; x += 2) {
      const s = sampleStreams([a, b], x, 0, 100);
      expect(s.weight).toBeGreaterThan(0.02); // never drops out mid-gap
      expect(Math.hypot(s.dirX - prev.dirX, s.dirZ - prev.dirZ)).toBeLessThan(0.2);
      prev = s;
    }
    const mid = sampleStreams([a, b], 0, 0, 100);
    expect(mid.dirX).toBeGreaterThan(0.5);
    expect(mid.dirZ).toBeGreaterThan(0.5);
  });

  test("flows along the stream's own direction", () => {
    const north: StreamZone = { ...east, dirX: 0, dirZ: -1, halfLen: 20, halfWid: 50 };
    const s = sampleStreams([north], 0, 0);
    expect(s.dirX).toBeCloseTo(0);
    expect(s.dirZ).toBeCloseTo(-1);
  });

  test("overlapping copies are averaged, not added", () => {
    const s = sampleStreams([east, { ...east }], 0, 0);
    expect(s.dirX).toBeCloseTo(1);
    expect(s.weight).toBe(1);
  });

  test("pieces laid end to end blend continuously at the seam", () => {
    const a: StreamZone = { ...east, cx: -50, dirX: 1, dirZ: 0 };
    const b: StreamZone = { ...east, cx: 50, dirX: 0, dirZ: 1, halfLen: 20, halfWid: 50 };
    let prev = sampleStreams([a, b], -30, 0);
    for (let x = -29; x <= 30; x++) {
      const s = sampleStreams([a, b], x, 0);
      expect(s.weight).toBe(1);
      expect(Math.hypot(s.dirX, s.dirZ)).toBeCloseTo(1); // constant speed
      expect(Math.hypot(s.dirX - prev.dirX, s.dirZ - prev.dirZ)).toBeLessThan(0.2);
      prev = s;
    }
    expect(sampleStreams([a, b], -30, 0).dirX).toBeGreaterThan(0.99);
    expect(sampleStreams([a, b], 30, 0).dirZ).toBeGreaterThan(0.99);
  });

  test("opposing streams cancel", () => {
    const s = sampleStreams([east, { ...east, dirX: -1 }], 0, 0);
    expect(Math.hypot(s.dirX, s.dirZ)).toBeCloseTo(0);
  });

  test("outside every stream there is no flow", () => {
    expect(sampleStreams([east], 500, 500)).toEqual({ dirX: 0, dirZ: 0, weight: 0 });
  });
});

describe("whirlpools", () => {
  test("the pull grows as you get closer", () => {
    const far = whirlpoolVelocity(wp, 100 - 55, 0, params);
    const near = whirlpoolVelocity(wp, 100 - 15, 0, params);
    expect(Math.hypot(near.vx, near.vz)).toBeGreaterThan(Math.hypot(far.vx, far.vz));
    expect(near.proximity).toBeGreaterThan(far.proximity);
  });

  test("no pull beyond the reach", () => {
    const v = whirlpoolVelocity(wp, 100 - 61, 0, params);
    expect(v).toEqual({ vx: 0, vz: 0, proximity: 0 });
    expect(whirlpoolProximity(wp, 60, params)).toBe(0);
  });

  test("pulls towards the centre and swirls round it", () => {
    const v = whirlpoolVelocity(wp, 80, 0, params);
    expect(v.vx).toBeGreaterThan(0); // inward (+x)
    expect(v.vz).not.toBe(0); // swirl
    const ccw = whirlpoolVelocity(wp, 80, 0, { ...params, spin: -1 });
    expect(Math.sign(ccw.vz)).toBe(-Math.sign(v.vz));
  });

  test("stays below the peak speed and scales with the pull setting", () => {
    const one = whirlpoolVelocity(wp, 85, 0, params);
    const two = whirlpoolVelocity(wp, 85, 0, { ...params, pull: 2 });
    expect(Math.hypot(one.vx, one.vz)).toBeLessThan(WHIRLPOOL_PULL_SPEED * 1.2);
    expect(two.vx).toBeCloseTo(one.vx * 2);
  });

  test("picks the nearest whirlpool", () => {
    const n = nearestWhirlpool([wp, { cx: 0, cz: 0, radius: 5 }], 10, 0);
    expect(n?.index).toBe(1);
    expect(nearestWhirlpool([], 0, 0)).toBeNull();
  });
});

describe("reach and facing", () => {
  test("the reach is configurable, 0 is a hard edge", () => {
    expect(streamWeight(east, 53, 0, 40)).toBeGreaterThan(0);
    expect(streamWeight(east, 53, 0, 0)).toBe(0);
    expect(streamWeight(east, 53, 0, 100)).toBeGreaterThan(streamWeight(east, 53, 0, 40));
  });

  test("yaw looks along the flow and eases the short way round", () => {
    // Forward is (-sin yaw, -cos yaw): yaw 0 faces -z, +x flow needs -90 degrees.
    expect(yawForDirection(0, -1)).toBeCloseTo(0);
    expect(yawForDirection(1, 0)).toBeCloseTo(-Math.PI / 2);
    // Target +pi from -0.9pi: the short way is downwards, through the wrap.
    expect(easeYawToward(-Math.PI * 0.9, 0, 1, 0.1)).toBeLessThan(-Math.PI * 0.9);
    let yaw = 0;
    for (let i = 0; i < 600; i++) yaw = easeYawToward(yaw, 1, 0, 1 / 60);
    expect(yaw).toBeCloseTo(-Math.PI / 2, 2);
    expect(easeYawToward(0.3, 0, 0, 1)).toBe(0.3);
  });
});

describe("wave heading", () => {
  test("waves swing round to the stream's flow and back when it is left", () => {
    const rt = new StreamifyRuntime();
    // A stream flowing towards +x: crests travel along (sin h, cos h) = (1, 0), h = pi/2.
    (rt as unknown as { streams: StreamZone[] }).streams = [east];
    const s = { ...STREAMIFY_DEFAULTS };
    let h = 0;
    for (let i = 0; i < 600; i++) h = rt.waveDirection(1 / 60, 0, 0, h, s);
    expect(h).toBeCloseTo(Math.PI / 2, 1);
    expect(rt.steersWaves).toBe(true);
    // Far away from every stream the heading is left alone again.
    for (let i = 0; i < 600; i++) h = rt.waveDirection(1 / 60, 5000, 5000, 0.3, s);
    expect(h).toBeCloseTo(0.3, 3);
    expect(rt.steersWaves).toBe(false);
    // Switched off: untouched.
    expect(rt.waveDirection(1 / 60, 0, 0, 0.3, { ...s, streamifyWaveFollow: false })).toBe(0.3);
  });
});
