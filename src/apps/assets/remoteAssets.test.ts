import { describe, expect, test } from "bun:test";
import { hasDayNightPair } from "@/apps/day-night/dayNightBackdrop";
import { type AssetsQueryData, isRemoteAssetId, toRemoteAssets } from "./remoteAssets";

const backdrop = (era: "PRESENT" | "FUTURE", timeOfDay: "DAY" | "NIGHT") => ({
  era,
  timeOfDay,
  file: { url: `https://files.test/${era}-${timeOfDay}.png` },
});

const data: AssetsQueryData = {
  levels: [
    {
      id: "a",
      name: "Pier",
      format: "OBJ",
      scale: 2,
      file: { url: "https://files.test/pier.obj" },
      texture: null,
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: 90, z: 0 },
    },
  ],
  environments: [
    {
      id: "b",
      name: "Bay",
      rotationY: 45,
      backdrops: [
        backdrop("FUTURE", "NIGHT"),
        backdrop("PRESENT", "NIGHT"),
        backdrop("PRESENT", "DAY"),
      ],
    },
    { id: "c", name: "Empty", rotationY: 0, backdrops: [] },
  ],
};

describe("toRemoteAssets", () => {
  const { scenes, environments } = toRemoteAssets(data);

  test("levels keep their placement and get ids of their own", () => {
    expect(scenes).toEqual([
      {
        id: "asset-a",
        name: "Pier",
        appId: "assets",
        remote: {
          format: "OBJ",
          url: "https://files.test/pier.obj",
          textureUrl: null,
          position: [1, 2, 3],
          rotation: [0, 90, 0],
          scale: 2,
        },
      },
    ]);
    expect(isRemoteAssetId(scenes[0].id)).toBe(true);
    expect(isRemoteAssetId("Strandpark2")).toBe(false);
  });

  test("backdrops become eras and times; an environment without any is left out", () => {
    expect(environments.map((e) => e.id)).toEqual(["asset-b"]);
    const [present, future] = environments[0].eras;
    expect([present.id, future.id]).toEqual(["present", "future"]);
    expect(hasDayNightPair(present.times)).toBe(true);
    expect(future.times).toEqual([
      {
        id: "night",
        name: "Natt",
        remote: { url: "https://files.test/FUTURE-NIGHT.png", rotationY: 45, timeOfDay: 0 },
      },
    ]);
  });
});
