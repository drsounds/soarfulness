import { describe, expect, test } from "bun:test";
import {
  addShortcut,
  controlElementId,
  DEFAULT_SHORTCUTS_CONFIG,
  fromShortcutsFile,
  findShortcut,
  placeElement,
  removeShortcut,
  resetElementPosition,
  sanitizeShortcutsConfig,
  setElementHidden,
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
      elements: {
        "hud:wind": { x: 0.2, y: -5, hidden: true },
        "hud:ride": { x: "far" },
        "topbar:share": "nope",
      },
    });
    expect(c.shortcuts.map((s) => s.key)).toEqual(["rainAmount", "snowOn"]);
    expect(c.shortcuts[0]).toEqual({ id: "a", key: "rainAmount", label: "Rain" });
    expect(c.shortcuts[1].id).not.toBe("a");
    expect(c.elements).toEqual({ "hud:wind": { x: 0.2, y: -1, hidden: true } });
    expect(sanitizeShortcutsConfig(null)).toEqual(DEFAULT_SHORTCUTS_CONFIG);
  });

  test("version 1 hidden HUD buttons become hidden elements", () => {
    const c = sanitizeShortcutsConfig({ shortcuts: [], hudHidden: ["wind", 3], hudOrder: ["x"] });
    expect(c.elements).toEqual({ "hud:wind": { hidden: true } });
  });

  test("add is idempotent per key and per row, remove by id", () => {
    let c = addShortcut(DEFAULT_SHORTCUTS_CONFIG, "rainOn");
    c = addShortcut(c, "rainOn");
    expect(c.shortcuts.length).toBe(1);
    expect(removeShortcut(c, c.shortcuts[0].id).shortcuts).toEqual([]);

    const row = { group: "weather", label: "WIND VOLUME", labelKey: "wind.volume" };
    c = addShortcut(c, { row });
    c = addShortcut(c, { row: { ...row, label: "VINDVOLYM" } });
    expect(c.shortcuts.length).toBe(2);
    expect(
      findShortcut(c, { row: { group: "weather", label: "x", labelKey: "wind.volume" } })?.row,
    ).toEqual(row);
    expect(findShortcut(c, { row: { group: "sound", label: "WIND VOLUME" } })).toBeUndefined();
  });

  test("row shortcuts survive sanitizing; shortcuts with neither row nor key are dropped", () => {
    const c = sanitizeShortcutsConfig({
      shortcuts: [
        { id: "r", row: { group: "time", label: "TIME", labelKey: "dial.env.time" } },
        { id: "n", row: { group: "", label: "X" } },
        { id: "k", key: "rainOn", row: "bad" },
      ],
    });
    expect(c.shortcuts.map((s) => s.id)).toEqual(["r", "k"]);
    expect(c.shortcuts[0].row).toEqual({ group: "time", label: "TIME", labelKey: "dial.env.time" });
    expect(c.shortcuts[1]).toEqual({ id: "k", key: "rainOn" });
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

  test("place, hide and reset elements", () => {
    let c = placeElement(DEFAULT_SHORTCUTS_CONFIG, "hud:wind", 0.1, -0.25);
    expect(c.elements["hud:wind"]).toEqual({ x: 0.1, y: -0.25 });
    c = setElementHidden(c, "hud:wind", true);
    expect(c.elements["hud:wind"]).toEqual({ x: 0.1, y: -0.25, hidden: true });
    c = resetElementPosition(c, "hud:wind");
    expect(c.elements["hud:wind"]).toEqual({ hidden: true });
    c = setElementHidden(c, "hud:wind", false);
    expect(c.elements).toEqual({});
  });

  test("removing a control drops its layout", () => {
    let c = addShortcut(DEFAULT_SHORTCUTS_CONFIG, "rainOn");
    const id = c.shortcuts[0].id;
    c = placeElement(c, controlElementId(id), 0.3, 0.3);
    c = removeShortcut(c, id);
    expect(c).toEqual(DEFAULT_SHORTCUTS_CONFIG);
  });

  test("export file round trip; foreign files rejected", () => {
    const c = placeElement(addShortcut(DEFAULT_SHORTCUTS_CONFIG, "rainOn"), "clock", 0.5, 0);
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
