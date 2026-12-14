import { describe, expect, test } from "bun:test";
import {
  addShortcut,
  DEFAULT_SHORTCUTS_CONFIG,
  fromShortcutsFile,
  moveHudItem,
  moveShortcut,
  orderHudIds,
  removeShortcutByKey,
  sanitizeShortcutsConfig,
  setHudHidden,
  toShortcutsFile,
  updateShortcut,
} from "./config";
import {
  buildLabelIndex,
  formatShortcutValue,
  nextOption,
  numberRange,
  resolveRowKeys,
  snapToStep,
  type ShortcutTarget,
} from "./targets";
import { camelPrefixes, gatingSwitches, inactiveReason, isShortcutActive } from "./visibility";

describe("config", () => {
  test("sanitize drops junk and keeps valid entries", () => {
    const c = sanitizeShortcutsConfig({
      shortcuts: [
        { id: "a", key: "rainAmount", style: "slider", label: "  Rain  " },
        { id: "a", key: "snowOn" },
        { key: 3 },
        "x",
      ],
      trayPosition: "sideways",
      hudOrder: ["wind", 4, "wind", "tornado"],
      hudHidden: "nope",
      hudSide: "left",
    });
    expect(c.shortcuts.map((s) => s.key)).toEqual(["rainAmount", "snowOn"]);
    expect(c.shortcuts[0]).toMatchObject({ id: "a", style: "slider", label: "Rain" });
    expect(c.shortcuts[1].id).not.toBe("a");
    expect(c.shortcuts[1].style).toBe("chip");
    expect(c.trayPosition).toBe("top");
    expect(c.hudOrder).toEqual(["wind", "tornado"]);
    expect(c.hudHidden).toEqual([]);
    expect(c.hudSide).toBe("left");
    expect(sanitizeShortcutsConfig(null)).toEqual(DEFAULT_SHORTCUTS_CONFIG);
  });

  test("add is idempotent per key, remove by key", () => {
    let c = addShortcut(DEFAULT_SHORTCUTS_CONFIG, "rainOn");
    c = addShortcut(c, "rainOn");
    expect(c.shortcuts.length).toBe(1);
    expect(removeShortcutByKey(c, "rainOn").shortcuts).toEqual([]);
  });

  test("update clears empty label and false always", () => {
    let c = addShortcut(DEFAULT_SHORTCUTS_CONFIG, "rainOn");
    const id = c.shortcuts[0].id;
    c = updateShortcut(c, id, { label: "R", always: true });
    expect(c.shortcuts[0]).toMatchObject({ label: "R", always: true });
    c = updateShortcut(c, id, { label: " ", always: false });
    expect("label" in c.shortcuts[0]).toBe(false);
    expect("always" in c.shortcuts[0]).toBe(false);
  });

  test("move shortcuts and HUD items", () => {
    let c = ["a", "b", "c"].reduce(addShortcut, DEFAULT_SHORTCUTS_CONFIG);
    c = moveShortcut(c, c.shortcuts[2].id, -1);
    expect(c.shortcuts.map((s) => s.key)).toEqual(["a", "c", "b"]);
    c = moveShortcut(c, c.shortcuts[0].id, -1);
    expect(c.shortcuts.map((s) => s.key)).toEqual(["a", "c", "b"]);

    const ids = ["mode:float", "mode:swing", "divider", "wind"];
    expect(orderHudIds(ids, ["wind", "gone"])).toEqual([
      "wind",
      "mode:float",
      "mode:swing",
      "divider",
    ]);
    c = moveHudItem(c, ids, "wind", -2);
    expect(orderHudIds(ids, c.hudOrder)).toEqual(["mode:float", "wind", "mode:swing", "divider"]);
    c = setHudHidden(c, "wind", true);
    c = setHudHidden(c, "wind", true);
    expect(c.hudHidden).toEqual(["wind"]);
    expect(setHudHidden(c, "wind", false).hudHidden).toEqual([]);
  });

  test("export file round trip; foreign files rejected", () => {
    const c = addShortcut({ ...DEFAULT_SHORTCUTS_CONFIG, trayPosition: "left" }, "rainOn");
    const file = JSON.parse(JSON.stringify(toShortcutsFile(c)));
    expect(fromShortcutsFile(file)).toEqual(c);
    expect(fromShortcutsFile({ app: "aquafulness-preset", config: {} })).toBeNull();
    expect(fromShortcutsFile({ ...file, version: 99 })).toBeNull();
  });
});

describe("visibility", () => {
  const values = {
    rainOn: false,
    rainAmount: 100,
    hoodOn: true,
    hoodLowerOn: false,
    hoodLowerSize: 1,
    camFov: 70,
    swingSpeed: 1,
    freakOutOn: true,
    freakOutSwingSpeed: 1,
  };
  const ctx = { values, cameraMode: "float" };

  test("camel prefixes and gating switches", () => {
    expect(camelPrefixes("hoodLowerSize")).toEqual(["hood", "hoodLower"]);
    expect(gatingSwitches("hoodLowerSize", values)).toEqual(["hoodOn", "hoodLowerOn"]);
    expect(gatingSwitches("rainOn", values)).toEqual([]);
  });

  test("feature settings follow their switch, the switch itself always shows", () => {
    expect(isShortcutActive("rainAmount", ctx)).toBe(false);
    expect(isShortcutActive("rainOn", ctx)).toBe(true);
    expect(isShortcutActive("rainAmount", { ...ctx, values: { ...values, rainOn: true } })).toBe(
      true,
    );
    expect(isShortcutActive("hoodLowerSize", ctx)).toBe(false);
    expect(isShortcutActive("hoodLowerOn", ctx)).toBe(true);
    expect(isShortcutActive("camFov", ctx)).toBe(true);
    expect(isShortcutActive("freakOutSwingSpeed", ctx)).toBe(true);
    expect(inactiveReason("rainAmount", ctx)).toEqual({ switch: "rainOn" });
  });

  test("camera mode settings need their mode", () => {
    expect(isShortcutActive("swingSpeed", ctx)).toBe(false);
    expect(isShortcutActive("swingSpeed", { ...ctx, cameraMode: "swing" })).toBe(true);
    expect(inactiveReason("swingSpeed", ctx)).toEqual({ mode: "swing" });
    const byApp = { ...ctx, modeOfKey: (k: string) => (k === "camFov" ? "noclip" : undefined) };
    expect(isShortcutActive("camFov", byApp)).toBe(false);
  });

  test("switched-off apps hide their settings", () => {
    expect(isShortcutActive("rainOn", { ...ctx, appOnForKey: () => false })).toBe(false);
  });
});

describe("targets", () => {
  const num: ShortcutTarget = {
    key: "rainAmount",
    kind: "number",
    label: "AMOUNT",
    min: 0,
    max: 10,
    step: 0.5,
    int: false,
  };

  test("label index resolves duplicates by group", () => {
    const index = buildLabelIndex(
      [
        { key: "rainVolume", label: "dial.volume" },
        { key: "windVolume", label: "dial.volume" },
        { key: "rainOn", label: "dial.rain" },
      ],
      (k) => ({ "dial.volume": "Volume", "dial.rain": "REGN" })[k] ?? k,
    );
    const groupOf = (k: string) => (k.startsWith("rain") ? "weather" : "sound");
    expect(resolveRowKeys(index, "volume ", null, groupOf)).toEqual(["rainVolume", "windVolume"]);
    expect(resolveRowKeys(index, "VOLUME", "sound", groupOf)).toEqual(["windVolume"]);
    expect(resolveRowKeys(index, "Regn", "weather", groupOf)).toEqual(["rainOn"]);
    expect(resolveRowKeys(index, "nothing", null, groupOf)).toEqual([]);
  });

  test("ranges, snapping, formatting", () => {
    expect(numberRange(num, 4)).toEqual({ min: 0, max: 10 });
    expect(numberRange(num, 25)).toEqual({ min: 0, max: 25 });
    expect(numberRange({ ...num, hardMax: 50 }, 25)).toEqual({ min: 0, max: 50 });
    expect(snapToStep(num, 3.3)).toBe(3.5);
    expect(formatShortcutValue(num, 3.5, { on: "ON", off: "OFF" })).toBe("3.5");
    const b: ShortcutTarget = { ...num, kind: "bool" };
    expect(formatShortcutValue(b, true, { on: "PÅ", off: "AV" })).toBe("PÅ");
    const e: ShortcutTarget = { ...num, kind: "enum", options: ["silver", "white"] };
    expect(nextOption(e, "white")).toBe("silver");
    expect(nextOption(e, "missing")).toBe("silver");
  });
});
