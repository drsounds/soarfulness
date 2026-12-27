import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PRESET_TAB_FIELDS } from "@/lib/settingsShared";
import { correctPitch, hzToMidi, midiToHz, nearestScaleNote, noteName, SCALES } from "./music";
import { playsByTouch, THEREMIN_DEFAULTS, THEREMIN_SETTING_KEYS } from "./settings";
import { combFeedback } from "./RoomReverb";
import { thereminStatusKey } from "./thereminLink";

test("notes and scales", () => {
  expect(midiToHz(69)).toBe(440);
  expect(hzToMidi(midiToHz(61.3))).toBeCloseTo(61.3);
  expect(noteName(60)).toBe("C4");
  expect(nearestScaleNote(71.9, SCALES.pentatonicMinor, 0)).toBe(72);
  expect(nearestScaleNote(61, SCALES.major, 2)).toBe(61);
  expect(correctPitch(60.4, SCALES.chromatic, 0, 0.5)).toBeCloseTo(60.2);
});

test("the camera is off until asked for, and presets and links never carry it", () => {
  expect(THEREMIN_DEFAULTS.thereminOn).toBe(false);
  const shared = new Set<string>(Object.values(PRESET_TAB_FIELDS).flat());
  expect(THEREMIN_SETTING_KEYS.filter((k) => shared.has(k))).toEqual([]);
});

test("touch plays when asked, or when there is no camera", () => {
  const s = { ...THEREMIN_DEFAULTS, thereminOn: true };
  expect(playsByTouch(s)).toBe(false);
  expect(playsByTouch({ ...s, thereminTouch: true })).toBe(true);
  expect(playsByTouch({ ...s, thereminCamera: "off" })).toBe(true);
  expect(playsByTouch({ ...s, thereminCamera: "off", thereminOn: false })).toBe(false);
});

test("the room decays 60 dB in the time asked for, and never feeds back forever", () => {
  expect(combFeedback(0.05, 2) ** (2 / 0.05)).toBeCloseTo(0.001);
  expect(combFeedback(0.05, 1000)).toBeLessThan(1);
});

describe("status line", () => {
  const ready = { roaming: "off", camera: "on", hands: "ready", background: "ready" } as const;
  const s = THEREMIN_DEFAULTS;
  test("says what stands in the way, most important first", () => {
    expect(thereminStatusKey({ ...ready, camera: "denied" }, s, false)).toBe("denied");
    expect(thereminStatusKey({ ...ready, hands: "loading" }, s, true)).toBe("loadingHands");
    expect(thereminStatusKey({ ...ready, background: "failed" }, s, true)).toBe("backgroundFailed");
    expect(thereminStatusKey(ready, s, false)).toBe("muted");
    expect(thereminStatusKey(ready, s, true)).toBe("play");
  });

  test("every language has every text", () => {
    const dir = join(import.meta.dir, "../../locales");
    const keys = (o: object, path = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" ? keys(v, `${path}${k}.`) : [`${path}${k}`],
      );
    const texts = (file: string) =>
      keys(JSON.parse(readFileSync(join(dir, file), "utf8")).dial.theremin).sort();
    const en = texts("en.json");
    for (const file of readdirSync(dir)) expect(texts(file), file).toEqual(en);
  });
});
