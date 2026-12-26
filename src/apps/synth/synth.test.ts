import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Hand } from "@/apps/theremin/types";
import { PRESET_TAB_FIELDS } from "@/lib/settingsShared";
import { detectPitch } from "./detectPitch";
import { readGestures } from "./gestures";
import { GRAIN_WINDOW, planGrain } from "./grain";
import { noise, normalizeImpulse, shapeImpulse } from "./impulse";
import { KeyBus, type KeyEvent } from "./KeyBus";
import { seededRandom } from "./random";
import { SYNTH_DEFAULTS, SYNTH_SETTING_KEYS } from "./settings";
import { encodeWav, interleave16 } from "./wav";

const RATE = 48000;
const rms = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);

describe("pitch detection", () => {
  const tone = (hz: number, harmonics: number[]) =>
    Float32Array.from({ length: RATE / 2 }, (_, i) =>
      harmonics.reduce((s, a, h) => s + a * Math.sin((2 * Math.PI * hz * (h + 1) * i) / RATE), 0),
    );
  for (const hz of [82, 220, 440, 987])
    test(`${hz} Hz`, () => {
      const cents = (found: number | null) => Math.abs(1200 * Math.log2(found! / hz));
      expect(cents(detectPitch(tone(hz, [1]), RATE))).toBeLessThan(15);
      expect(cents(detectPitch(tone(hz, [0.3, 0.6, 0.5, 0.2]), RATE))).toBeLessThan(15);
    });
  test("noise and silence have none", () => {
    expect(detectPitch(noise("white", RATE / 2, 1), RATE)).toBeNull();
    expect(detectPitch(new Float32Array(RATE), RATE)).toBeNull();
  });
});

describe("grains", () => {
  test("never read outside the sample, whatever the settings", () => {
    const random = seededRandom(7);
    for (let i = 0; i < 2000; i++) {
      const s = {
        ...SYNTH_DEFAULTS,
        synthGrainSize: 5 + random() * 995,
        synthGrainSpray: random(),
        synthGrainScatter: random() * 1200,
        synthGrainReverse: random(),
      };
      const seconds = 0.02 + random() * 5;
      const g = planGrain(s, seconds, random(), 0.1 + random() * 8, random);
      expect(g.offset).toBeGreaterThanOrEqual(-1e-9);
      expect(g.offset + g.length).toBeLessThanOrEqual(seconds + 1e-9);
      expect(g.duration).toBeGreaterThan(0);
      expect(Math.abs(g.pan)).toBeLessThanOrEqual(1);
    }
  });
  test("start and end in silence", () => {
    expect(GRAIN_WINDOW[0]).toBeCloseTo(0);
    expect(GRAIN_WINDOW[32]).toBeCloseTo(1);
    expect(GRAIN_WINDOW[64]).toBeCloseTo(0);
  });
});

describe("impulse response", () => {
  for (const color of ["white", "pink", "brown"] as const)
    test(`${color} noise dies away, and normalizes to equal energy`, () => {
      const out = shapeImpulse(noise(color, RATE * 2, 3), SYNTH_DEFAULTS, RATE);
      expect(out.length).toBe(Math.floor(SYNTH_DEFAULTS.synthIrLength * RATE));
      const part = out.length / 6;
      expect(rms(out.slice(0, part))).toBeGreaterThan(10 * rms(out.slice(-part)));
      normalizeImpulse([out]);
      expect(rms(out) * Math.sqrt(out.length)).toBeCloseTo(1);
    });
  test("reversed swells, and a short sample is used whole", () => {
    const s = { ...SYNTH_DEFAULTS, synthIrReverse: true };
    const out = shapeImpulse(noise("white", 4800, 3), s, RATE);
    expect(out.length).toBe(4800);
    expect(rms(out.slice(-1000))).toBeGreaterThan(rms(out.slice(0, 1000)));
  });
});

test("WAV file", async () => {
  const pcm = interleave16([new Float32Array([0, 1, -2]), new Float32Array([0.5, 0, 0])]);
  expect([...pcm]).toEqual([0, 16384, 32767, 0, -32767, 0]);
  const v = new DataView(await encodeWav([pcm, pcm], RATE, 2).arrayBuffer());
  expect(v.byteLength).toBe(44 + 24);
  expect(v.getUint32(24, true)).toBe(RATE);
  expect(v.getUint32(40, true)).toBe(24);
});

test("gestures push only what they are assigned to", () => {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const lying = points.map((p, i) => (i === 9 ? { ...p, x: 0.1 } : p));
  const hands: Hand[] = [
    { role: "pitch", points: lying, pinch: 0.5 },
    { role: "volume", points, pinch: 0.4 },
  ];
  const s = { ...SYNTH_DEFAULTS, synthTiltPitch: "vibrato" as const, synthGestureAmount: 0.5 };
  expect(readGestures(hands, s)).toEqual({ vibrato: 0.5, brightness: 0.2 });
  expect(readGestures([], s)).toEqual({});
});

test("a key held from two places sounds until both let go", () => {
  const bus = new KeyBus();
  const events: KeyEvent["type"][] = [];
  bus.subscribe((e) => events.push(e.type));
  bus.on(60, 1, "screen");
  bus.on(60, 1, "computer");
  bus.off(60, "screen");
  expect(events).toEqual(["on"]);
  bus.releaseAll("computer");
  expect(events).toEqual(["on", "off"]);
});

test("presets and links never carry it", () => {
  const shared = new Set<string>(Object.values(PRESET_TAB_FIELDS).flat());
  expect(SYNTH_SETTING_KEYS.filter((k) => shared.has(k))).toEqual([]);
});

test("every language has every text", () => {
  const dir = join(import.meta.dir, "../../locales");
  const keys = (o: object, path = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === "object" ? keys(v, `${path}${k}.`) : [`${path}${k}`],
    );
  const texts = (file: string) =>
    keys(JSON.parse(readFileSync(join(dir, file), "utf8")).dial.synth).sort();
  const en = texts("en.json");
  for (const file of readdirSync(dir)) expect(texts(file), file).toEqual(en);
});
