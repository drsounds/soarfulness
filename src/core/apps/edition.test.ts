import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readAppFlagConfig } from "./appFlags";
import { editionFromUserAgent } from "./edition";
import { AppFlags } from "./flags";
import { AppRegistry } from "./registry";
import { SKUS } from "./skus";
import type { AppManifest } from "./types";

const APPS_DIR = join(import.meta.dir, "../../apps");
const realRegistry = () =>
  new AppRegistry(
    readdirSync(APPS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => ({
        manifest: JSON.parse(
          readFileSync(join(APPS_DIR, d.name, "manifest.json"), "utf8"),
        ) as AppManifest,
      })),
  );

describe("edition (Android flavor)", () => {
  test("is read from the AppEdition/<id> user agent tag", () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 AppEdition/aquafulness";
    expect(editionFromUserAgent(ua)).toBe("aquafulness");
    expect(editionFromUserAgent("Mozilla/5.0 Chrome/131.0")).toBeUndefined();
    expect(editionFromUserAgent(undefined)).toBeUndefined();
  });

  test("picks a known SKU over VITE_APP_SKU and ignores unknown ones", () => {
    expect(readAppFlagConfig({}, "aquafulness").sku).toBe("aquafulness");
    expect(readAppFlagConfig({ VITE_APP_SKU: "full" }, "aquafulness").sku).toBe("aquafulness");
    expect(readAppFlagConfig({}, "soarfulness").sku).toBe("full");
    expect(readAppFlagConfig({}).sku).toBe("full");
  });

  test("every SKU only names installed apps", () => {
    const reg = realRegistry();
    for (const sku of Object.values(SKUS))
      for (const id of [...(sku.enabled ?? []), ...(sku.disabled ?? [])])
        expect(`${sku.id}: ${id} ${reg.has(id)}`).toBe(`${sku.id}: ${id} true`);
  });

  test("Aquafulness keeps swimming and drops the other modes, whirlpools and the hood", () => {
    const f = new AppFlags(realRegistry(), { sku: "aquafulness" }, { skus: SKUS });
    expect(f.isAvailable("swimmer")).toBe(true);
    for (const id of [
      "fly",
      "swing",
      "bodyflight",
      "watercraft",
      "ride",
      "tornado",
      "streamify",
      "hood",
    ])
      expect(`${id} ${f.isAvailable(id)}`).toBe(`${id} false`);
    // Everything else stays, e.g. weather and the settings tools.
    for (const id of ["wind", "rain", "snow", "aurora", "shortcuts"])
      expect(`${id} ${f.isAvailable(id)}`).toBe(`${id} true`);
  });

  test("Soarfulness (full) has every app", () => {
    const reg = realRegistry();
    const f = new AppFlags(reg, { sku: "full" }, { skus: SKUS });
    expect(f.availableIds().length).toBe(reg.list().length);
  });
});
