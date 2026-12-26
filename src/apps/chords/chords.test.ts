import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PRESET_TAB_FIELDS } from "@/lib/settingsShared";
import { CHORDS_SETTING_KEYS } from "./settings";
import { ChordPlayer, type ChordInput, type ChordOptions } from "./ChordPlayer";
import { FingerReader } from "./fingers";
import {
  bendNotes,
  CHORD_FORMAT_IDS,
  CHORD_SCALE_IDS,
  CHORD_SCALES,
  CHORD_TOP,
  chordName,
  chordRoot,
  chordSteps,
  chordShape,
  gapSemitones,
  melodyRoot,
  moveNotes,
  nextFitting,
  voiceChord,
} from "./harmony";
import { fingerNote, RIFFS, riffNotes } from "./riffs";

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
          const chord = chordShape(chordSteps(degree, key, format));
          const base = melodyRoot(chordRoot(degree, key), before);
          const pitches = before.map((n) => n % 12);
          const melodies = RIFFS.flatMap((r) =>
            [1, 2, 3, 4].map((gap) => riffNotes(r, chord, gap)),
          );
          for (const above of [
            ...melodies.flat(),
            ...[0, 1, 2, 3].map((f) => fingerNote(f, chord)),
          ]) {
            // A note of the chord, in the octaves right above it.
            expect(pitches).toContain((base + above) % 12);
            expect(base + above).toBeGreaterThan(Math.max(...before));
            expect(base + above).toBeLessThanOrEqual(before[1] + 12 + 11 + 24);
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

test("with a step gap, every new chord leaps on top, and every riff between its notes", () => {
  for (const scale of CHORD_SCALE_IDS)
    for (const format of CHORD_FORMAT_IDS)
      for (let from = 0; from < 7; from++)
        for (let to = 0; to < 7; to++) {
          if (from === to) continue;
          const key = { root: 9, scale };
          const voice = (d: number, before: number[]) =>
            voiceChord(chordRoot(d, key), chordSteps(d, key, format), before, 2);
          const a = voice(from, []);
          expect(Math.abs(voice(to, a).at(-1)! - a.at(-1)!)).toBeGreaterThanOrEqual(3);
        }
  for (const scale of CHORD_SCALE_IDS)
    for (const format of CHORD_FORMAT_IDS)
      for (let degree = 0; degree < 7; degree++)
        for (const gap of [1, 2, 3, 4]) {
          const chord = chordShape(chordSteps(degree, { root: 0, scale }, format));
          const riffs = RIFFS.map((r) => riffNotes(r, chord, gap));
          for (const riff of riffs)
            for (let i = 1; i < riff.length; i++)
              expect(Math.abs(riff[i] - riff[i - 1])).toBeGreaterThanOrEqual(gapSemitones(gap));
          // Four fingers, four different riffs.
          expect(new Set(riffs.map(String)).size).toBe(4);
        }
});

test("with a step gap, a finger takes its note further", () => {
  const c = [48, 60, 64, 67];
  // C to F would rub against the E, so C goes one step; E leaps to A, G to B.
  expect(bendNotes(c, [1], 1, C, 2)).toEqual([48, 60, 69, 67]);
  expect(bendNotes(c, [2], 1, C, 2)).toEqual([48, 60, 64, 71]);
});

test("one note of the chord moves at a time, up over the others or down under them", () => {
  expect(moveNotes([48, 55, 60, 64], 1)).toEqual([48, 60, 64, 67]);
  expect(moveNotes([48, 55, 60, 64], 2)).toEqual([48, 64, 67, 72]);
  expect(moveNotes([48, 55, 60, 64], -1)).toEqual([48, 52, 55, 60]);
  // Nothing goes under the bass.
  expect(moveNotes([48, 55, 60, 64], -2)).toEqual([48, 52, 55, 60]);
});

test("a finger moves its own note of the chord to the nearest one that fits", () => {
  const c = [48, 60, 64, 67];
  // E to F (sus4), G to A (sixth), C to D (add9).
  expect(bendNotes(c, [1], 1, C)).toEqual([48, 60, 65, 67]);
  expect(bendNotes(c, [2], 1, C)).toEqual([48, 60, 64, 69]);
  expect(bendNotes(c, [0], 1, C)).toEqual([48, 62, 64, 67]);
  expect(bendNotes(c, [1], -1, C)).toEqual([48, 60, 62, 67]);
  expect(bendNotes(c, [1, 2], 1, C)).toEqual([48, 60, 65, 69]);
  expect(bendNotes(c, [], 1, C)).toEqual(c);
});

test("whatever the fingers do, the chord stays in the scale and nothing rubs that didn't", () => {
  const rubs = (chord: number[]) => {
    const low = [...chord].sort((a, b) => a - b);
    return low.flatMap((a, i) => low.slice(i + 1).filter((b) => (b - a) % 12 === 1)).length;
  };
  for (const scale of CHORD_SCALE_IDS)
    for (const format of CHORD_FORMAT_IDS)
      for (let degree = 0; degree < 7; degree++)
        for (const by of [-2, -1, 1, 2])
          for (let mask = 0; mask < 16; mask++) {
            const key = { root: 9, scale };
            const chord = voiceChord(chordRoot(degree, key), chordSteps(degree, key, format), []);
            const gap = 1 + (mask % 4);
            const bent = bendNotes(
              chord,
              [0, 1, 2, 3].filter((f) => mask & (1 << f)),
              by,
              key,
              gap,
            );
            for (const n of bent)
              expect((CHORD_SCALES[scale] as readonly number[]).includes((n + 3) % 12)).toBe(true);
            expect(new Set(bent).size).toBe(bent.length);
            expect(bent[0]).toBe(chord[0]);
            expect(rubs(bent)).toBeLessThanOrEqual(rubs(chord));
          }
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
    gap: 1,
    tempo: 60,
    meter: 4,
    chordGrid: 0,
    melodyGrid: 0,
    chordLevel: 0.5,
    melodyLevel: 0.8,
  };
  const start = () => {
    const held = {
      chord: new Set<number>(),
      melody: new Set<number>(),
      hum: new Set<number>(),
      song: new Set<number>(),
    };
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
      noteShift: 0,
      chordShift: 0,
      bends: [],
      bendBy: 1,
      gesture: false,
      touch: false,
      finger: null,
      hum: null,
      song: null,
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
    // The next note of the riff, now in G major.
    show(true);
    expect([...held.melody].every((n) => [7, 11, 2].includes(n % 12))).toBe(true);
    frame({ finger: null });
    expect(held.melody.size).toBe(0);
  });

  test("fingers change the chord while it sounds, and the melody goes along", () => {
    const { player, held, frame } = start();
    const still = { ...options, riffs: false };
    frame({ finger: 1 }, 0.02, still);
    const plain = [...held.chord].sort();
    const third = plain.findIndex((n, i) => i > 0 && n % 12 === 4) - 1;
    frame({ bends: [third] }, 0.02, still);
    expect(player.changes()).toBe("E→F");
    expect(player.harmony(still).steps.sort()).toEqual([0, 5, 7]);
    expect([...held.melody]).toEqual([77]);
    frame({ bends: [] }, 0.02, still);
    expect([...held.chord].sort()).toEqual(plain);
    expect([...held.melody]).toEqual([76]);
  });

  test("another finger changes the riff on the way, without starting over", () => {
    const { player, log, frame } = start();
    for (let i = 0; i < 51; i++) frame({ finger: 0 });
    expect(player.riff(options)).toBe("arpeggio");
    frame({ finger: 1 });
    expect(player.riff(options)).toBe("leaps");
    for (let i = 0; i < 25; i++) frame();
    // Place 2 and 3 of the leaps: the root, the fifth.
    expect(log).toEqual([72, 76, 72, 79]);
    frame({ finger: null });
    expect(player.riff(options)).toBeNull();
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

  describe("in time", () => {
    // One beat is a second, or 20 frames.
    const timed = { ...options, chordGrid: 1, melodyGrid: 0.5 };
    const play = () => {
      const p = start();
      const frames = (n: number, patch: Partial<ChordInput> = {}, o = timed) => {
        for (let i = 0; i < n; i++) p.frame(patch, 0.05, o);
      };
      return { ...p, frames };
    };

    test("the first note is the first beat, and a gesture waits for the next one", () => {
      const { player, held, frames } = play();
      frames(1);
      expect(held.chord.size).toBe(4);
      expect(player.beatOf(4)).toBe(0);
      frames(9);
      // Pinched and let go again between two beats.
      frames(4, { gesture: true });
      frames(5, { gesture: false });
      expect(player.waiting).toBe(true);
      expect(player.names(timed).now).toBe("C");
      frames(3);
      expect(player.waiting).toBe(false);
      expect(player.names(timed).now).toBe("G");
      expect(player.beatOf(4)).toBe(1);
    });

    test("on the bar it waits for the whole bar", () => {
      const { player, frames } = play();
      const bar = { ...timed, chordGrid: 3 };
      frames(5, {}, bar);
      frames(4, { gesture: true }, bar);
      frames(49, { gesture: false }, bar);
      expect(player.names(bar).now).toBe("C");
      frames(4, {}, bar);
      expect(player.names(bar).now).toBe("G");
    });

    test("where the hand is on the beat decides its note", () => {
      const { player, frames } = play();
      frames(1, { note: 60 });
      frames(5, { note: 64, noteShift: 1 });
      expect(player.lead).toEqual({ note: 60, shift: 0 });
      frames(7, { note: 67, noteShift: -1 });
      expect(player.lead).toEqual({ note: 67, shift: -1 });
      frames(1, { gesture: null, reach: 0 });
      expect(player.lead).toBeNull();
    });

    test("a short touch is heard on the next beat, and a lifted hand rings until it", () => {
      const { held, frames } = play();
      frames(12);
      frames(3, { gesture: null, reach: 0 });
      expect(held.chord.size).toBe(4);
      frames(8);
      expect(held.chord.size).toBe(0);
      frames(3, { touch: true, gesture: false, reach: 1 });
      frames(2, { gesture: null, reach: 0 });
      expect(held.chord.size).toBe(0);
      frames(14);
      expect(held.chord.size).toBe(4);
      frames(20);
      expect(held.chord.size).toBe(0);
    });

    test("a finger waits for the half beat, and its riff keeps to the beat", () => {
      const { log, frames } = play();
      frames(4);
      frames(3, { finger: 0 });
      expect(log).toEqual([]);
      frames(5);
      expect(log).toEqual([72]);
      frames(10);
      expect(log).toEqual([72, 76]);
    });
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
