import { describe, expect, it } from "bun:test";
import * as THREE from "three";
import { isEyeOnly, markEyeOnly, unmarkEyeOnly, withEyeOnlyHidden } from "./eyeOnly";

describe("eyeOnly", () => {
  it("hides marked visible objects only while drawing, then restores them", () => {
    const hood = new THREE.Mesh();
    const hiddenHood = new THREE.Mesh();
    hiddenHood.visible = false;
    const world = new THREE.Mesh();
    markEyeOnly(hood);
    markEyeOnly(hiddenHood);
    const seen = withEyeOnlyHidden(() => [hood.visible, hiddenHood.visible, world.visible]);
    expect(seen).toEqual([false, false, true]);
    expect(hood.visible).toBe(true);
    expect(hiddenHood.visible).toBe(false);
    expect(world.visible).toBe(true);
    unmarkEyeOnly(hood);
    unmarkEyeOnly(hiddenHood);
  });

  it("restores visibility when the draw throws", () => {
    const o = new THREE.Object3D();
    markEyeOnly(o);
    expect(() =>
      withEyeOnlyHidden(() => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(o.visible).toBe(true);
    unmarkEyeOnly(o);
    expect(isEyeOnly(o)).toBe(false);
  });
});

describe("hood objects are eye-only", () => {
  it("marks the flat hood, 3D hood and float suit", async () => {
    const { Hood } = await import("@/apps/hood/Hood");
    const { HoodMesh3D } = await import("@/apps/hood/HoodMesh");
    const { FloatSuit } = await import("@/apps/hood/FloatSuit");
    const scene = new THREE.Scene();
    const h = new Hood(scene, 0);
    const m = new HoodMesh3D(scene, 0);
    const s = new FloatSuit(scene);
    const marked = scene.children.filter(isEyeOnly);
    expect(marked.length).toBe(3);
    h.dispose();
    m.dispose();
    s.dispose();
    expect(scene.children.filter(isEyeOnly).length).toBe(0);
  });
});
