import { describe, expect, it } from "bun:test";
import {
  DEFAULT_CUSTOM_WATER_TYPE_COLOR,
  MAX_CUSTOM_WATER_TYPES,
  sanitizeCustomWaterTypes,
} from "@/lib/waterTypes";

describe("sanitizeCustomWaterTypes", () => {
  it("normalizes names, colors, and opacity", () => {
    expect(
      sanitizeCustomWaterTypes([
        { name: "  Blue lagoon  ", color: "#12aBcD", opacity: 0.4 },
        { name: "", color: "red", opacity: 4 },
        { name: 7, color: "#123456", opacity: Number.NaN },
        null,
      ]),
    ).toEqual([
      { name: "Blue lagoon", color: "#12aBcD", opacity: 0.4 },
      { name: "Custom water", color: DEFAULT_CUSTOM_WATER_TYPE_COLOR, opacity: 1 },
      { name: "Custom water", color: "#123456", opacity: 1 },
    ]);
  });

  it("limits the number and length of custom types", () => {
    const types = Array.from({ length: MAX_CUSTOM_WATER_TYPES + 3 }, (_, i) => ({
      name: `Type ${i}`.padEnd(50, "x"),
      color: "#123456",
      opacity: -1,
    }));
    const sanitized = sanitizeCustomWaterTypes(types);
    expect(sanitized).toHaveLength(MAX_CUSTOM_WATER_TYPES);
    expect(sanitized[0].name).toHaveLength(40);
    expect(sanitized[0].opacity).toBe(0);
  });
});
