import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PRESET_TAB_FIELDS } from "@/lib/settingsShared";
import { HUM_SETTING_KEYS } from "./settings";
import {
  ChordPlayer,
  type ChordInput,
  type ChordOptions,
  type HumInput,
} from "@/apps/chords/ChordPlayer";
import { CHORD_SCALE_IDS, CHORD_SCALES, holdsPitch, PROGRESSIONS } from "@/apps/chords/harmony";
import { fromStep, isSong, toStep } from "@/apps/chords/song";
import { compose, oneVoice, tuningOf, type ComposeOptions, type HeardNote } from "./compose";
import { PitchTracker, readPitchOf } from "./PitchTracker";

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

describe("pitch", () => {
  const RATE = 48000;
  const voice = (midi: number, seconds = 0.06, level = 0.1) =>
    Float32Array.from({ length: Math.round(RATE * seconds) }, (_, i) => {
      const w = 2 * Math.PI * hz(midi) * (i / RATE);
      return level * (Math.sin(w) + 0.6 * Math.sin(2 * w + 1) + 0.3 * Math.sin(3 * w));
    });

  test("reads every note of a voice, in the right octave", () => {
    for (const rate of [44100, 48000])
      for (let midi = 38; midi <= 81; midi += 0.5) {
        const w = 2 * Math.PI * hz(midi);
        const data = Float32Array.from(
          { length: Math.round(rate * 0.06) },
          (_, i) => Math.sin((w * i) / rate) + 0.8 * Math.sin((2 * w * i) / rate + 1),
        );
        const read = readPitchOf(data, rate)!;
        expect(Math.abs(69 + 12 * Math.log2(read.hz / 440) - midi)).toBeLessThan(0.25);
      }
  });

  test("hears no note in silence, in soft sound or in noise", () => {
    const t = new PitchTracker();
    let seed = 1;
    const noise = Float32Array.from({ length: 2880 }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    });
    for (let i = 0; i < 30; i++) {
      expect(t.read(new Float32Array(2880), RATE, i / 60, 0.01)).toBeNull();
      expect(t.read(voice(60, 0.06, 0.001), RATE, i / 60, 0.01)).toBeNull();
      expect(t.read(noise, RATE, i / 60, 0.01)).toBeNull();
    }
  });

  test("follows a voice, but not a single wrong octave", () => {
    const t = new PitchTracker();
    let time = 0;
    const sing = (midi: number, frames: number) => {
      for (let i = 0; i < frames; i++) t.read(voice(midi), RATE, (time += 1 / 60), 0.01);
      return t.note && Math.round(t.note);
    };
    expect(sing(57, 6)).toBe(57);
    expect(sing(45, 3)).toBe(57);
    expect(sing(57, 1)).toBe(57);
    expect(sing(60, 6)).toBe(60);
    expect(sing(48, 12)).toBe(48);
  });
});

const OPTIONS: ComposeOptions = {
  root: 9,
  scale: "minor",
  format: "triad",
  progression: "fitting",
  tempo: 80,
  meter: 4,
  melodyGrid: 0.5,
  chordGrid: 1,
  snap: "scale",
  key: "move",
};
/** What Basic Pitch hears when these notes (MIDI, beats) are hummed. */
const hum = (notes: [number, number][], { tempo = 80, off = 0, sloppy = 0 } = {}): HeardNote[] => {
  let beat = 0.4;
  return notes.map(([note, beats], i) => {
    const start = ((beat + (i % 2 ? sloppy : -sloppy)) * 60) / tempo;
    beat += beats;
    return { start, end: (beat * 60) / tempo - 0.04, note: note + off, loudness: 0.9 };
  });
};
const TUNE: [number, number][] = [
  [57, 1],
  [60, 1],
  [64, 2],
  [65, 1],
  [64, 1],
  [62, 2],
  [59, 1],
  [62, 1],
  [60, 1],
  [59, 1],
  [57, 4],
];
const played = (o: ComposeOptions, notes: HeardNote[]) =>
  compose(notes, o)!.notes.map((n) => [fromStep(n, o), n.beats]);

describe("composing", () => {
  test("a hummed phrase comes back in time and in key", () => {
    expect(played(OPTIONS, hum(TUNE))).toEqual(TUNE);
    // Unevenly, a little fast, out of tune, and two semitones up.
    const off = hum(TUNE, { sloppy: 0.08, tempo: 84, off: 2.3 });
    expect(played(OPTIONS, off)).toEqual(TUNE);
  });

  test("notes split by vibrato are joined, and echoes an octave away are left out", () => {
    const [a, b] = hum([
      [57, 2],
      [60, 1],
    ]);
    const mid = (a.start + a.end) / 2;
    const heard = [
      { ...a, end: mid },
      { ...a, start: mid + 0.02, note: 57.2 },
      { ...a, note: 69, loudness: 0.4 },
      b,
    ];
    expect(oneVoice(heard).map((n) => Math.round(n.note))).toEqual([57, 60]);
    expect(tuningOf(hum(TUNE, { off: 0.3 }))).toBeCloseTo(0.3);
    expect(tuningOf(hum(TUNE, { off: -0.4 }))).toBeCloseTo(-0.4);
  });

  test("the chords carry the melody, and begin and end at home", () => {
    const song = compose(hum(TUNE), OPTIONS)!;
    expect(song.beats % 4).toBe(0);
    expect(song.chords[0]).toEqual({ beat: 0, degree: 0 });
    expect(song.chords.at(-1)!.degree).toBe(0);
    let carried = 0;
    let all = 0;
    for (const n of song.notes) {
      const { degree } = song.chords.findLast((c) => c.beat <= n.beat)!;
      all += n.beats;
      if (holdsPitch(degree, OPTIONS, "triad", fromStep(n, OPTIONS) % 12)) carried += n.beats;
    }
    expect(carried / all).toBeGreaterThan(0.7);
    expect(isSong(JSON.parse(JSON.stringify(song)))).toBe(true);
  });

  test("a fixed progression changes chord on every bar", () => {
    const { chords } = compose(hum(TUNE), { ...OPTIONS, progression: "I V VI IV" })!;
    expect(chords.map((c) => c.degree)).toEqual([0, 4, 5, 3]);
  });

  test("the grid and the progression decide, however wildly it was hummed or heard", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      let time = 0;
      const heard = Array.from({ length: 1 + Math.floor(random() * 25) }, () => {
        const start = (time += random());
        return { start, end: start + random() * 1.5, note: 45 + random() * 30, loudness: random() };
      });
      const progression = i % 2 ? "II V I" : "I V VI IV";
      const melodyGrid = [0, 0.5, 1][i % 3];
      const o: ComposeOptions = { ...OPTIONS, progression, melodyGrid, meter: 3 + (i % 2) };
      const song = compose(heard, o);
      if (!song) continue;
      const list = PROGRESSIONS[progression];
      expect(song.beats % (o.meter * list.length)).toBe(0);
      expect(song.chords).toEqual(
        Array.from({ length: song.beats / o.meter }, (_, bar) => ({
          beat: bar * o.meter,
          degree: list[bar % list.length],
        })),
      );
      let end = 0;
      for (const n of song.notes) {
        expect((n.beat / (melodyGrid || 0.5)) % 1).toBe(0);
        expect((n.beats / (melodyGrid || 0.5)) % 1).toBe(0);
        expect(n.beat).toBeGreaterThanOrEqual(end);
        end = n.beat + n.beats;
        expect(n.alter).toBe(0);
        const { degree } = song.chords.findLast((c) => c.beat <= n.beat)!;
        if (n.beat % o.meter === 0 || n.beats > 1)
          expect(holdsPitch(degree, o, "triad", fromStep(n, o) % 12)).toBe(true);
      }
      expect(end).toBeLessThanOrEqual(song.beats);
    }
  });

  test("pulled to the chord, every note belongs to its chord", () => {
    const o = { ...OPTIONS, snap: "chord" } as const;
    const song = compose(hum(TUNE), o)!;
    for (const n of song.notes) {
      const { degree } = song.chords.findLast((c) => c.beat <= n.beat)!;
      expect(holdsPitch(degree, o, "triad", fromStep(n, o) % 12)).toBe(true);
    }
  });

  test("nothing hummed is no song", () => {
    expect(compose([], OPTIONS)).toBeNull();
    expect(compose([{ start: 1, end: 1.03, note: 60, loudness: 1 }], OPTIONS)).toBeNull();
  });

  test("notes survive being written as steps of any scale", () => {
    for (const scale of CHORD_SCALE_IDS)
      for (let root = 0; root < 12; root++)
        for (let note = 30; note < 90; note++) {
          const step = toStep(note, { root, scale });
          expect(fromStep(step, { root, scale })).toBe(note);
          const inScale = (CHORD_SCALES[scale] as readonly number[]).includes(
            (note - root + 120) % 12,
          );
          expect(step.alter === 0).toBe(inScale);
        }
  });
});

describe("humming along", () => {
  const options: ChordOptions = {
    root: 0,
    scale: "major",
    format: "triad",
    progression: "fitting",
    riffs: false,
    gap: 2,
    tempo: 60,
    meter: 4,
    chordGrid: 1,
    melodyGrid: 0.5,
    chordLevel: 0.5,
    melodyLevel: 0.8,
  };
  const start = (patch: Partial<HumInput> = {}) => {
    const held = new Map<string, Set<number>>();
    const on: string[] = [];
    const of = (source: string) => held.get(source) ?? held.set(source, new Set()).get(source)!;
    const player = new ChordPlayer({
      on(note, _v, source) {
        expect(of(source).has(note)).toBe(false);
        of(source).add(note);
        on.push(`${source} ${note}`);
      },
      off: (note, source) => expect(of(source).delete(note)).toBe(true),
    });
    const input: ChordInput = {
      time: 100,
      reach: 0,
      note: 60,
      noteShift: 0,
      chordShift: 0,
      bends: [],
      bendBy: 1,
      gesture: null,
      touch: false,
      finger: null,
      song: null,
      hum: {
        note: null,
        chords: true,
        melody: true,
        snap: "scale",
        interval: 0,
        octave: 0,
        level: 0.8,
        recording: false,
        ...patch,
      },
    };
    /** A beat is a second, or 20 frames. */
    const frames = (
      n: number,
      note: number | null,
      more: Partial<ChordInput> = {},
      o = options,
    ) => {
      for (let i = 0; i < n; i++) {
        input.time += 0.05;
        Object.assign(input, more);
        input.hum = { ...input.hum!, note };
        player.frame(input, o);
      }
    };
    return { player, of, on, frames, notes: (s: string) => [...of(s)].sort((a, b) => a - b) };
  };

  test("the voice alone starts the chords, and picks one that holds its note on the beat", () => {
    const { player, notes, frames } = start();
    frames(1, 64.2);
    expect(player.names(options).now).toBe("C");
    expect(notes("chord").length).toBe(4);
    expect(notes("hum")).toEqual([64]);
    frames(12, 65.3);
    expect(player.names(options).now).toBe("C");
    expect(notes("hum")).toEqual([65]);
    frames(9, 65.3);
    expect(player.names(options).now).toBe("F");
  });

  test("a voice off the beat never changes anything off the beat", () => {
    const { player, notes, frames } = start();
    frames(23, 60);
    frames(5, 62);
    expect(player.names(options).now).toBe("C");
    expect(notes("hum")).toEqual([60]);
    frames(5, 62);
    expect(player.names(options).now).toBe("C");
    expect(notes("hum")).toEqual([62]);
    frames(9, 62);
    expect(holdsPitch(player.degree, options, "triad", 2)).toBe(true);
  });

  test("a fixed progression keeps its order, one chord at a time", () => {
    const { player, frames } = start();
    const fixed = { ...options, progression: "I V VI IV" } as const;
    const seen: string[] = [];
    for (let beat = 0; beat < 8; beat++) {
      // Off the list's first chord from the start, and then all over the place.
      frames(beat === 0 ? 2 : 20, [69, 69, 69, 60, 65, 64, 62, 62][beat] + 0.3, {}, fixed);
      const { now } = player.names(fixed);
      if (now !== seen.at(-1)) seen.push(now);
    }
    expect(seen).toEqual(["C", "G", "Am", "F", "C", "G"]);
  });

  test("a breath doesn't stop the chords, but silence does", () => {
    const { notes, frames } = start();
    frames(17, 60);
    frames(5, null);
    expect(notes("chord").length).toBe(4);
    frames(20, null);
    expect(notes("chord")).toEqual([]);
    expect(notes("hum")).toEqual([]);
  });

  test("the second voice keeps its interval in the scale", () => {
    const { notes, frames } = start({ interval: 2, octave: 1, chords: false });
    frames(1, 60);
    expect(notes("hum")).toEqual([72, 76]);
    frames(12, 62);
    expect(notes("hum")).toEqual([74, 77]);
    expect(notes("chord")).toEqual([]);
  });

  test("a song brings its own chords, goes round, and stops at once", () => {
    const { player, on, notes, frames } = start({ octave: 0 });
    const song = {
      beats: 4,
      notes: [
        { beat: 0, beats: 1, step: 35, alter: 0 },
        { beat: 1, beats: 1, step: 35, alter: 0 },
        { beat: 2, beats: 2, step: 38, alter: 0 },
      ],
      chords: [
        { beat: 0, degree: 0 },
        { beat: 2, degree: 3 },
      ],
    };
    frames(1, null, { song });
    expect(player.names(options).now).toBe("C");
    frames(45, null);
    expect(player.names(options).now).toBe("F");
    expect(notes("song")).toEqual([65]);
    frames(40, null);
    expect(on.filter((n) => n.startsWith("song"))).toEqual([
      "song 60",
      "song 60",
      "song 65",
      "song 60",
    ]);
    frames(1, null, { song: null });
    expect(notes("song")).toEqual([]);
    frames(25, null);
    expect(notes("chord")).toEqual([]);
  });

  test("while a phrase is recorded only the beat goes on, from its first note", () => {
    const { player, of, frames } = start({ chords: false, melody: false, recording: true });
    frames(10, null);
    expect(player.beatOf(4)).toBeNull();
    frames(1, 60);
    expect(player.beatOf(4)).toBe(0);
    frames(21, 60);
    expect(player.beatOf(4)).toBe(1);
    expect(of("chord").size + of("hum").size).toBe(0);
  });
});

test("presets and links never carry it, and every language has every text", () => {
  const shared = new Set<string>(Object.values(PRESET_TAB_FIELDS).flat());
  expect(HUM_SETTING_KEYS.filter((k) => shared.has(k))).toEqual([]);
  const dir = join(import.meta.dir, "../../locales");
  const keys = (o: object, path = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === "object" ? keys(v, `${path}${k}.`) : [`${path}${k}`],
    );
  const texts = (file: string) =>
    keys(JSON.parse(readFileSync(join(dir, file), "utf8")).dial.hum).sort();
  const en = texts("en.json");
  for (const file of readdirSync(dir)) expect(texts(file), file).toEqual(en);
});
