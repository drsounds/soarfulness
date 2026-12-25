import { describe, expect, test } from "bun:test";
import {
  clearOverride,
  manifestTransform,
  mergeLinkedSceneTransforms,
  overridesForScene,
  putOverride,
  resolveSceneTransform,
  sanitizeSceneTransformOverrides,
  setOverrideAxis,
  withTransformOverride,
} from "./sceneTransform";

describe("manifestTransform", () => {
  test("fills defaults and expands a uniform scale", () => {
    expect(manifestTransform({})).toEqual({
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    expect(manifestTransform({ scale: 2, position: [1, 2, 3] }).scale).toEqual([2, 2, 2]);
    expect(manifestTransform({ scale: [1, 2, 3] }).scale).toEqual([1, 2, 3]);
    expect(manifestTransform(null).position).toEqual([0, 0, 0]);
  });
});

describe("overrides", () => {
  const manifest = { name: "x", position: [10, 0, 5] as [number, number, number], scale: 3 };

  test("an override part replaces the manifest's, the rest stays", () => {
    const t = resolveSceneTransform(manifest, { rotation: [0, 90, 0] });
    expect(t).toEqual({ position: [10, 0, 5], rotation: [0, 90, 0], scale: [3, 3, 3] });
  });

  test("withTransformOverride keeps other manifest fields and the same object when empty", () => {
    expect(withTransformOverride(manifest, undefined)).toBe(manifest);
    expect(withTransformOverride(manifest, {})).toBe(manifest);
    const m = withTransformOverride(manifest, { position: [0, 1, 0] });
    expect(m.name).toBe("x");
    expect(m.position).toEqual([0, 1, 0]);
    expect(m.scale).toEqual([3, 3, 3]);
  });

  test("setOverrideAxis fills the other axes from the current transform", () => {
    const cur = resolveSceneTransform(manifest, undefined);
    const o = setOverrideAxis(cur, undefined, "position", 1, -2);
    expect(o).toEqual({ position: [10, -2, 5] });
    const o2 = setOverrideAxis(resolveSceneTransform(manifest, o), o, "scale", 0, 0.5);
    expect(o2).toEqual({ position: [10, -2, 5], scale: [0.5, 3, 3] });
    expect(setOverrideAxis(cur, o, "position", 0, NaN)).toEqual(o);
  });

  test("clearOverride and putOverride drop empty entries", () => {
    const o = {
      position: [1, 2, 3] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
    };
    expect(clearOverride(o, "position")).toEqual({ scale: [1, 1, 1] });
    expect(clearOverride(o)).toEqual({});
    const all = putOverride({}, "user:abc", o);
    expect(all["user:abc"]).toEqual(o);
    expect(putOverride(all, "user:abc", {})).toEqual({});
  });
});

describe("sanitize and links", () => {
  test("sanitize keeps only whole finite vectors", () => {
    expect(
      sanitizeSceneTransformOverrides({
        a: { position: [1, 2, 3], rotation: [1, "x", 3], scale: [1, 2] },
        b: { rotation: [0, Infinity, 0] },
        c: "nope",
      }),
    ).toEqual({ a: { position: [1, 2, 3] } });
    expect(sanitizeSceneTransformOverrides(null)).toEqual({});
    expect(sanitizeSceneTransformOverrides([1])).toEqual({});
  });

  test("links carry only the current scene and merge over the visitor's", () => {
    const all = {
      a: { position: [1, 0, 0] as [number, number, number] },
      b: { scale: [2, 2, 2] as [number, number, number] },
    };
    expect(overridesForScene(all, "a")).toEqual({ a: all.a });
    expect(overridesForScene(all, null)).toEqual({});
    expect(mergeLinkedSceneTransforms(all, { a: { rotation: [0, 45, 0] } })).toEqual({
      a: { rotation: [0, 45, 0] },
      b: all.b,
    });
  });
});
