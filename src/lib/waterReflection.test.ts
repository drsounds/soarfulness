import { describe, expect, test } from "bun:test";
import {
  availableWaterReflection,
  cycleWaterReflection,
  SKYBOX_SURFACE_ID,
  waterReflectionOptions,
} from "./waterReflection";

describe("water reflection selection", () => {
  test("offers skybox even without installed surface photos", () => {
    expect(waterReflectionOptions([])).toEqual([null, SKYBOX_SURFACE_ID]);
    expect(cycleWaterReflection(null, [], 1)).toBe(SKYBOX_SURFACE_ID);
    expect(cycleWaterReflection(SKYBOX_SURFACE_ID, [], 1)).toBeNull();
  });

  test("cycles in both directions while preserving photo selections", () => {
    const surfaces = [{ id: "vanern" }, { id: "other" }];
    expect(waterReflectionOptions(surfaces)).toEqual([null, SKYBOX_SURFACE_ID, "vanern", "other"]);
    expect(cycleWaterReflection(SKYBOX_SURFACE_ID, surfaces, 1)).toBe("vanern");
    expect(cycleWaterReflection("vanern", surfaces, -1)).toBe(SKYBOX_SURFACE_ID);
    expect(cycleWaterReflection(null, surfaces, -1)).toBe("other");
    expect(cycleWaterReflection("missing", surfaces, 1)).toBe(SKYBOX_SURFACE_ID);
  });

  test("preserves built-in and installed selections when the catalog loads", () => {
    const surfaces = [{ id: "vanern" }];
    expect(availableWaterReflection(SKYBOX_SURFACE_ID, [])).toBe(SKYBOX_SURFACE_ID);
    expect(availableWaterReflection("vanern", surfaces)).toBe("vanern");
    expect(availableWaterReflection("missing", surfaces)).toBeNull();
    expect(availableWaterReflection(null, surfaces)).toBeNull();
  });
});
