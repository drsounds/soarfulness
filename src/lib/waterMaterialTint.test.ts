import { describe, expect, test } from "bun:test";
import { PRESET_TAB_FIELDS } from "./settingsShared";

describe("water material tint settings", () => {
  test("includes the tint color and opacity in water presets", () => {
    expect(PRESET_TAB_FIELDS.vatten).toContain("waterMaterialTintColor");
    expect(PRESET_TAB_FIELDS.vatten).toContain("waterMaterialTintOpacity");
  });
});
