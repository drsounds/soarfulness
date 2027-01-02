import { describe, expect, test } from "bun:test";
import { miniMapView } from "./miniMapView";
import { miniRange, pickOption, SCENE_MAP_MINI_SIZES } from "./settings";

const frame = { minX: -100, minZ: -50, width: 200, height: 100 };

describe("miniMapView", () => {
  test("scales so the range reaches the window edge", () => {
    const v = miniMapView(frame, { x: 0, z: 0, yaw: 0 }, 200, 50, false);
    expect(v.pxPerM).toBe(2);
    expect(v.layerW).toBe(400);
    expect(v.layerH).toBe(200);
  });

  test("puts the player at the center", () => {
    const v = miniMapView(frame, { x: 10, z: 5, yaw: 0 }, 100, 25, false);
    // pxPerM 2: player at (110*2, 55*2) in the layer.
    expect(v.layerTransform).toBe("translate(50px, 50px) rotate(0rad) translate(-220px, -110px)");
  });

  test("north up turns the arrow, not the map", () => {
    const v = miniMapView(frame, { x: 0, z: 0, yaw: Math.PI / 2 }, 100, 25, false);
    expect(v.mapRotation).toBe(0);
    expect(v.arrowRotation).toBeCloseTo(-Math.PI / 2);
    expect(v.north.x).toBeCloseTo(0);
    expect(v.north.y).toBeCloseTo(-1);
  });

  test("heading up turns the map so the arrow points up", () => {
    // yaw +90° looks west (-x); the map turns 90° clockwise so west is up.
    const v = miniMapView(frame, { x: 0, z: 0, yaw: Math.PI / 2 }, 100, 25, true);
    expect(v.arrowRotation).toBe(0);
    expect(v.mapRotation).toBeCloseTo(Math.PI / 2);
    // North then sits to the right.
    expect(v.north.x).toBeCloseTo(1);
    expect(v.north.y).toBeCloseTo(0);
  });
});

describe("mini map settings", () => {
  test("range is clamped and falls back on junk", () => {
    expect(miniRange(5)).toBe(10);
    expect(miniRange(5000)).toBe(1000);
    expect(miniRange("x")).toBe(60);
    expect(miniRange(NaN)).toBe(60);
  });
  test("unknown list values fall back", () => {
    expect(pickOption(SCENE_MAP_MINI_SIZES, "huge", "medium")).toBe("medium");
    expect(pickOption(SCENE_MAP_MINI_SIZES, "large", "medium")).toBe("large");
  });
});
