import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PRESET_TAB_FIELDS } from "@/lib/settingsShared";
import { CHORDS_SETTING_KEYS } from "./settings";
import { ChordPlayer, type ChordInput, type ChordOptions } from "./ChordPlayer";
import { FingerReader } from "./fingers";
import {
  CHORD_FORMAT_IDS,
  CHORD_SCALE_IDS,
  CHORD_SCALES,
  CHORD_TOP,
  chordName,
  chordRoot,
  chordSteps,
  melodyNote,
  nextFitting,
  voiceChord,
} from "./harmony";

const C = { root: 0, scale: "major" } as const;
const AM = { root: 9, scale: "harmonicMinor" } as const;

test("chord names", () => {
  const names = (key: typeof C | typeof AM, format: "triad" | "seventh") =>
    [0, 1, 2, 3, 4, 5, 6].map((d) => chordName(d, key, format)).join(" ");
  expect(names(C, "triad")).toBe("C Dm Em F G Am B°");
  expect(names(C, "seventh")).toBe("Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bø7");
  expect(names(AM, "triad")).toBe("Am B° C+ Dm E F G♯°");
  expect(names(AM, "seventh")).toBe("Ammaj7 Bø7 C+maj7 Dm7 E7 Fmaj7 G♯°7");
  expect(chordName(4, C, "sus4")).toBe("Gsus4");
});

test("every chord and every melody note is in the scale, and they never share a key", () => {
  for (const scale of CHORD_SCALE_IDS)
    for (const format of CHORD_FORMAT_IDS)
      for (let root = 0; root < 12; root++) {
        const key = { root, scale };
        const inScale = (n: number) =>
          (CHORD_SCALES[scale] as readonly number[]).includes((n - root + 120) % 12);
        let before: number[] = [];
        for (let degree = 0; degree < 7; degree++) {
          before = voiceChord(chordRoot(degree, key), chordSteps(degree, key, format), before);
          expect(before.every(inScale)).toBe(true);
          expect(before[0] % 12).toBe(chordRoot(degree, key));
          expect(new Set(before).size).toBe(before.length);
          expect(Math.max(...before)).toBeLessThanOrEqual(CHORD_TOP);
          for (let step = 0; step < 8; step++) {
            const n = melodyNote(degree, step, key);
            expect(inScale(n)).toBe(true);
            expect(n).toBeGreaterThan(CHORD_TOP);
          }
        }
      }
});

test("chords flow: C to F keeps the C and moves the rest by a step", () => {
  const c = voiceChord(0, [0, 4, 7], []);
  const f = voiceChord(5, [0, 4, 7], c);
  expect(f.slice(1).filter((n) => c.includes(n))).toHaveLength(1);
  for (const n of f.slice(1))
    expect(Math.min(...c.slice(1).map((m) => Math.abs(m - n)))).toBeLessThanOrEqual(2);
});

test("the next chord follows the hand", () => {
  expect(nextFitting(0, C, "triad", null, [])).toBe(3);
  expect(nextFitting(0, C, "triad", 67, [])).toBe(4);
  expect(nextFitting(0, C, "triad", 64, [])).toBe(5);
  expect(nextFitting(4, C, "triad", null, [])).toBe(0);
});

describe("fingers", () => {
  const hand = (...bent: number[]) => {
    const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    for (let f = 0; f < 4; f++) {
      points[5 + f * 4] = { x: f, y: 0, z: 0 };
      points[6 + f * 4] = { x: f, y: 1, z: 0 };
      points[8 + f * 4] = bent.includes(f) ? { x: f, y: 0, z: 0.5 } : { x: f, y: 2, z: 0 };
    }
    return points;
  };
  test("the latest bent finger plays, and a fist is a rest", () => {
    const r = new FingerReader();
    expect(r.read(hand())).toBeNull();
    expect(r.read(hand(0))).toBe(0);
    expect(r.read(hand(0, 2))).toBe(2);
    expect(r.read(hand(0))).toBe(0);
    expect(r.read(hand(0, 1, 2, 3))).toBeNull();
  });
});

describe("player", () => {
  const options: ChordOptions = {
    ...C,
    format: "triad",
    progression: "I V VI IV",
    riffs: true,
    tempo: 60,
    chordLevel: 0.5,
    melodyLevel: 0.8,
  };
  const start = () => {
    const held = { chord: new Set<number>(), melody: new Set<number>() };
    const log: number[] = [];
    const player = new ChordPlayer({
      on(note, _velocity, source) {
        expect(held[source].has(note)).toBe(false);
        held[source].add(note);
        if (source === "melody") log.push(note);
      },
      off: (note, source) => expect(held[source].delete(note)).toBe(true),
    });
    let time = 100;
    const input: ChordInput = {
      time,
      reach: 1,
      note: 60,
      gesture: false,
      touch: false,
      finger: null,
    };
    const frame = (patch: Partial<ChordInput> = {}, seconds = 0.02, o = options) => {
      time += seconds;
      player.frame(Object.assign(input, patch, { time }), o);
    };
    /** Long enough to count. */
    const show = (gesture: boolean) => {
      for (let i = 0; i < 6; i++) frame({ gesture });
    };
    return { player, held, log, frame, show };
  };

  test("one gesture is one chord, however long it is held", () => {
    const { player, held, frame, show } = start();
    show(false);
    expect(player.names(options)).toEqual({ now: "C", next: "G" });
    expect(held.chord.size).toBe(4);
    show(true);
    show(true);
    show(false);
    expect(player.names(options)).toEqual({ now: "G", next: "Am" });
    show(true);
    expect(player.names(options).now).toBe("Am");
    // One shaky frame is neither letting go nor a new gesture.
    frame({ gesture: false });
    show(true);
    expect(player.names(options).now).toBe("Am");
    frame({ reach: 0 });
    expect(held.chord.size).toBe(0);
  });

  test("a hand that arrives already pinched doesn't skip a chord", () => {
    const { player, show } = start();
    show(true);
    expect(player.names(options).now).toBe("C");
  });

  test("every new touch is the next chord, and a long break starts over", () => {
    const { player, frame } = start();
    const touch = () => frame({ touch: true, gesture: true, reach: 1 });
    const lift = () => frame({ touch: false, gesture: null, reach: 0 });
    touch();
    touch();
    expect(player.names(options).now).toBe("C");
    lift();
    touch();
    expect(player.names(options).now).toBe("G");
    lift();
    frame({}, 7);
    touch();
    expect(player.names(options).now).toBe("C");
  });

  test("a held finger plays its riff in time and follows the chord", () => {
    const { held, log, frame, show } = start();
    frame({ finger: 0 });
    for (let i = 0; i < 60; i++) frame();
    expect(log).toEqual([72, 76, 79]);
    show(true);
    expect([...held.melody][0]).toBe(86);
    frame({ finger: null });
    expect(held.melody.size).toBe(0);
  });

  test("without riffs a finger holds its note", () => {
    const { log, frame } = start();
    for (let i = 0; i < 60; i++) frame({ finger: 1 }, 0.02, { ...options, riffs: false });
    expect(log).toEqual([76]);
  });

  test("silence lets go of everything", () => {
    const { player, held, frame } = start();
    frame({ finger: 2 });
    player.silence();
    expect(held.chord.size + held.melody.size).toBe(0);
    frame();
    expect(held.chord.size).toBe(4);
  });
});

test("presets and links never carry it, and every language has every text", () => {
  const shared = new Set<string>(Object.values(PRESET_TAB_FIELDS).flat());
  expect(CHORDS_SETTING_KEYS.filter((k) => shared.has(k))).toEqual([]);
  const dir = join(import.meta.dir, "../../locales");
  const keys = (o: object, path = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === "object" ? keys(v, `${path}${k}.`) : [`${path}${k}`],
    );
  const texts = (file: string) =>
    keys(JSON.parse(readFileSync(join(dir, file), "utf8")).dial.chords).sort();
  const en = texts("en.json");
  for (const file of readdirSync(dir)) expect(texts(file), file).toEqual(en);
});
