import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readAppFlagConfig } from "./appFlags";
import {
  EDITIONS,
  buildEdition,
  editionFromHost,
  editionFromUserAgent,
  editionSku,
} from "./edition";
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

  test("is read from the site's host name", () => {
    expect(editionFromHost("aquafulness.app.spacify.se")).toBe("aquafulness");
    expect(editionFromHost("Soarfulness.app.spacify.se:443")).toBe("soarfulness");
    expect(editionFromHost("soarfulness.lovable.app")).toBe("soarfulness");
    expect(editionFromHost("app.aquafulness.se")).toBe("aquafulness");
    expect(editionFromHost("roamnium.app.spacify.se")).toBe("roamnium");
    expect(editionFromHost("localhost:8080")).toBeUndefined();
    expect(editionFromHost(undefined)).toBeUndefined();
  });

  test("each edition names a known SKU and its own site", () => {
    expect(editionSku("aquafulness")).toBe("aquafulness");
    expect(editionSku("soarfulness")).toBe("full");
    expect(editionSku("roamnium")).toBe("full");
    expect(editionSku("nope")).toBeUndefined();
    for (const e of Object.values(EDITIONS)) expect(SKUS[e.sku]?.id).toBe(e.sku);
    const hosts = Object.values(EDITIONS).map((e) => new URL(e.publicUrl).host);
    expect(new Set(hosts).size).toBe(hosts.length);
  });

  test("matches the Android flavors' ids and update sites", () => {
    const gradle = readFileSync(join(import.meta.dir, "../../../android/app/build.gradle"), "utf8");
    const strings = (flavor: string) =>
      readFileSync(
        join(import.meta.dir, `../../../android/app/src/${flavor}/res/values/strings.xml`),
        "utf8",
      );
    for (const e of Object.values(EDITIONS)) {
      expect(gradle).toContain(`applicationId "${e.androidAppId}"`);
      expect(gradle).toContain(`appLinkHost: "${new URL(e.publicUrl).host}"`);
      const res = strings(e.id === "soarfulness" ? "main" : e.id);
      expect(res).toContain(
        `<string name="live_update_url" translatable="false">${e.updateUrl}</string>`,
      );
    }
  });

  test("the Docker image's VITE_APP_EDITION is the fallback", () => {
    const before = process.env.VITE_APP_EDITION;
    try {
      process.env.VITE_APP_EDITION = "aquafulness";
      expect(buildEdition()).toBe("aquafulness");
      process.env.VITE_APP_EDITION = "nope";
      expect(buildEdition()).toBeUndefined();
    } finally {
      if (before === undefined) delete process.env.VITE_APP_EDITION;
      else process.env.VITE_APP_EDITION = before;
    }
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
