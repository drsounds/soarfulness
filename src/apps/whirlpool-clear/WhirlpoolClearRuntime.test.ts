import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import type { FrameContext } from "@/core/apps/types";
import { WhirlpoolClearRuntime } from "./WhirlpoolClearRuntime";
import { WHIRLPOOL_CLEAR_DEFAULTS } from "./settings";

const mesh = (name: string, x: number, z: number, size = 2) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
  m.name = name;
  m.position.set(x, 0, z);
  return m;
};

function setup() {
  const model = new THREE.Group();
  const wrapper = new THREE.Group();
  model.add(wrapper);
  const rock = mesh("Rock", 5, 0);
  const far = mesh("Far", 100, 0);
  const ground = mesh("Ground", 0, 0, 1000);
  const hook = mesh("Top-hook", 3, 0);
  wrapper.add(rock, far, ground, hook);
  const decoRoot = new THREE.Group();
  const deco = new THREE.Group();
  deco.add(mesh("Deco", 0, 0));
  deco.position.set(0, 0, -3);
  decoRoot.add(deco);
  return { model, rock, far, ground, hook, decoRoot, deco };
}

const frame = (
  model: THREE.Object3D,
  roots: THREE.Object3D[],
  active: boolean,
  extra: Partial<FrameContext> = {},
) =>
  ({
    dt: 10,
    model,
    extraRoots: roots,
    whirlpool: { active, x: 0, z: 0, radius: 10 },
    ...extra,
  }) as unknown as FrameContext;

describe("WhirlpoolClearRuntime", () => {
  test("pushes objects out of the radius and back", () => {
    const s = setup();
    const rt = new WhirlpoolClearRuntime();
    const cfg = { ...WHIRLPOOL_CLEAR_DEFAULTS, whirlpoolClearMargin: 0 };
    for (let i = 0; i < 40; i++) rt.frame(frame(s.model, [s.decoRoot], true), cfg);
    // Near edge at x = 4 slides to the radius.
    expect(s.rock.position.x).toBeCloseTo(11, 1);
    expect(s.far.position.x).toBe(100);
    expect(s.ground.position.x).toBe(0);
    expect(s.hook.position.x).toBe(3);
    // Decoration at z = -3 goes straight away from the center (-z).
    expect(s.deco.position.z).toBeCloseTo(-11, 1);
    for (let i = 0; i < 40; i++) rt.frame(frame(s.model, [s.decoRoot], false), cfg);
    expect(s.rock.position.x).toBeCloseTo(5, 3);
    expect(s.deco.position.z).toBeCloseTo(-3, 3);
  });

  test("does nothing when switched off, and leaves placed decorations alone", () => {
    const s = setup();
    const rt = new WhirlpoolClearRuntime();
    const off = { ...WHIRLPOOL_CLEAR_DEFAULTS, whirlpoolClearOn: false };
    for (let i = 0; i < 10; i++) rt.frame(frame(s.model, [s.decoRoot], true), off);
    expect(s.rock.position.x).toBe(5);
    for (let i = 0; i < 10; i++)
      rt.frame(
        frame(s.model, [s.decoRoot], true, { placingContent: true }),
        WHIRLPOOL_CLEAR_DEFAULTS,
      );
    expect(s.deco.position.z).toBe(-3);
    expect(s.rock.position.x).toBeGreaterThan(10);
  });

  test("a position rewritten by its owner becomes the new base", () => {
    const s = setup();
    const rt = new WhirlpoolClearRuntime();
    const cfg = { ...WHIRLPOOL_CLEAR_DEFAULTS, whirlpoolClearMargin: 0 };
    for (let i = 0; i < 40; i++) rt.frame(frame(s.model, [s.decoRoot], true), cfg);
    s.deco.position.set(0, 0, -3); // DEKORATIONER re-applied the saved transform
    for (let i = 0; i < 40; i++) rt.frame(frame(s.model, [s.decoRoot], true), cfg);
    expect(s.deco.position.z).toBeCloseTo(-11, 1);
  });
});
