import { describe, expect, test } from "bun:test";
import {
  getViewAspectStyle,
  isViewAspectResetShortcut,
  urlRequestsViewAspectReset,
  parseViewAspect,
  parseViewUiMode,
  VIEW_ASPECTS,
  VIEW_UI_MODES,
} from "./viewAspect";

describe("view aspect settings", () => {
  test("includes the screen default and requested ratios", () => {
    expect(VIEW_ASPECTS).toContain("screen");
    expect(VIEW_ASPECTS).toContain("4:3");
    expect(VIEW_ASPECTS).toContain("16:9");
    expect(VIEW_ASPECTS).toContain("9:6");
    expect(VIEW_ASPECTS).toContain("3:4");
    expect(parseViewAspect("unknown")).toBe("screen");
  });

  test("fits a selected ratio within the viewport while leaving screen sizing unchanged", () => {
    expect(getViewAspectStyle("screen")).toBeUndefined();
    expect(getViewAspectStyle("16:9")).toEqual({
      width: "min(100vw, calc(100dvh * 1.7777777777777777))",
      aspectRatio: "16 / 9",
      maxHeight: "100dvh",
    });
  });

  test("defaults overlays to following the view and supports independent full-screen placement", () => {
    expect(VIEW_UI_MODES).toEqual(["follow", "independent"]);
    expect(parseViewUiMode("independent")).toBe("independent");
    expect(parseViewUiMode("invalid")).toBe("follow");
  });
});

describe("view aspect reset escape hatches", () => {
  test("detects ?resetAspect and #resetAspect", () => {
    expect(urlRequestsViewAspectReset("?resetAspect", "")).toBe(true);
    expect(urlRequestsViewAspectReset("?a=1&resetAspect=1", "")).toBe(true);
    expect(urlRequestsViewAspectReset("", "#resetAspect")).toBe(true);
    expect(urlRequestsViewAspectReset("", "#x=1&resetAspect")).toBe(true);
    expect(urlRequestsViewAspectReset("?bath=abc", "#other")).toBe(false);
  });

  test("Ctrl/Cmd+Shift+0 is the reset shortcut", () => {
    const base = { ctrlKey: false, metaKey: false, shiftKey: true, altKey: false };
    expect(isViewAspectResetShortcut({ ...base, ctrlKey: true, key: ")", code: "Digit0" })).toBe(
      true,
    );
    expect(isViewAspectResetShortcut({ ...base, metaKey: true, key: "0" })).toBe(true);
    expect(isViewAspectResetShortcut({ ...base, key: ")", code: "Digit0" })).toBe(false);
    expect(
      isViewAspectResetShortcut({
        ...base,
        ctrlKey: true,
        shiftKey: false,
        key: "0",
        code: "Digit0",
      }),
    ).toBe(false);
  });
});
