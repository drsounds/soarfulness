import { describe, expect, test } from "bun:test";
import { floorLightingAmount } from "./floorLighting";

describe("seafloor lighting", () => {
  test("dims the floor at night and fully lights it by day", () => {
    expect(floorLightingAmount(-0.2, true)).toBeCloseTo(0.15);
    expect(floorLightingAmount(1, true)).toBe(1);
  });

  test("can preserve the unshaded floor look", () => {
    expect(floorLightingAmount(-0.2, false)).toBe(1);
  });
});
