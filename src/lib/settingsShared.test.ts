import { describe, expect, test } from "bun:test";
import {
  PRESET_TAB_FIELDS,
  bearingToWorldXZ,
  padToWorldXZ,
  worldXZBearing,
  worldXZToPad,
} from "./settingsShared";

describe("wave presets", () => {
  test("include wind chop and the independent swell controls", () => {
    expect(PRESET_TAB_FIELDS.vagor).toEqual(
      expect.arrayContaining(["detailWaves", "detailScale", "swellAmp", "swellSpeed"]),
    );
    expect(PRESET_TAB_FIELDS.vatten).toEqual(
      expect.arrayContaining(["detailWaves", "detailScale"]),
    );
  });
});

describe("view-relative direction pads", () => {
  test("a 90-degree camera turn displays a fixed world direction at -90 degrees", () => {
    const yaw = Math.PI / 2;
    const pad = worldXZToPad(0, 1, yaw);

    expect(pad.x).toBeCloseTo(0);
    expect(pad.y).toBeCloseTo(-1);
  });

  test("pad directions convert to world bearings and back for the current view", () => {
    const yaw = Math.PI / 2;
    const world = padToWorldXZ(1, 0, yaw);
    const bearing = worldXZBearing(world.x, world.z);
    const bearingWorld = bearingToWorldXZ(bearing, 1);
    const roundTrip = worldXZToPad(bearingWorld.x, bearingWorld.z, yaw);

    expect(bearing).toBeCloseTo(180);
    expect(roundTrip.x).toBeCloseTo(1);
    expect(roundTrip.y).toBeCloseTo(0);
  });
});
