import { afterEach, describe, expect, it } from "bun:test";
import { WindAudio, type WindSoundFrame } from "./WindAudio";

// A WebAudio stand-in that counts the calls that start and stop sound: the
// AudioContext's resume/suspend, the looped buffer sources' start/stop, and
// any <audio> element (there must be none: it takes Android audio focus).
const calls: Record<string, number> = {};
const count = (k: string) => (calls[k] = (calls[k] ?? 0) + 1);
let clock = 0;
const sources: { buffer: unknown }[] = [];
const tick = () => new Promise((r) => setTimeout(r, 0));
const param = () => ({ value: 0, setTargetAtTime() {} });
const node = () => ({
  connect: (n: unknown) => n,
  disconnect() {},
  start() {},
  stop() {},
  gain: param(),
  frequency: param(),
  Q: param(),
  pan: param(),
  playbackRate: param(),
});
class FakeCtx {
  state = "suspended";
  sampleRate = 8000;
  destination = node();
  get currentTime() {
    return clock;
  }
  createBuffer = (c: number, len: number) => {
    count("stretch");
    const data = Array.from({ length: c }, () => new Float32Array(len));
    return { numberOfChannels: c, sampleRate: 8000, getChannelData: (i: number) => data[i] };
  };
  createBufferSource = () => {
    const src = {
      ...node(),
      buffer: null as unknown,
      start: () => count("start"),
      stop: () => count("stop"),
    };
    sources.push(src);
    return src;
  };
  decodeAudioData = () => {
    const data = new Float32Array(8000);
    return Promise.resolve({ numberOfChannels: 1, sampleRate: 8000, getChannelData: () => data });
  };
  createBiquadFilter = node;
  createGain = node;
  createStereoPanner = node;
  createMediaElementSource = node;
  resume() {
    count("resume");
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    count("suspend");
    this.state = "suspended";
    return Promise.resolve();
  }
  close() {
    return Promise.resolve();
  }
}
const g = globalThis as unknown as Record<string, unknown>;
g.window = { AudioContext: FakeCtx, addEventListener() {}, removeEventListener() {} };
g.fetch = () =>
  Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
g.Audio = class {
  constructor() {
    count("element");
  }
  paused = true;
  playbackRate = 1;
  preservesPitch = true;
  play() {
    count("play");
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    count("pause");
    this.paused = true;
  }
};

const TRACK = "/apps/wind/sounds/wind.m4a";
const frame = (underwater: number, src = TRACK): WindSoundFrame => ({
  enabled: true,
  volume: 0.6,
  hearing: { apparent: 8, facing: 0.5, pan: 0 },
  windLevel: 1,
  underwater,
  src,
});

// One minute of floating on a swell that washes over the camera at each
// crest: under water and back up.
function swell(a: WindAudio, src = TRACK) {
  for (let i = 0; i < 3600; i++) {
    clock += 1 / 60;
    const d = -0.2 + 0.9 * Math.max(0, Math.sin((2 * Math.PI * clock) / 8)) ** 2;
    a.update(frame(d > 0 ? Math.min(1, d / 0.6) : 0, src));
  }
}

describe("WindAudio", () => {
  afterEach(() => {
    for (const k of Object.keys(calls)) delete calls[k];
    sources.length = 0;
  });

  it("does not stop and restart the recorded wind with the waves", async () => {
    const a = new WindAudio();
    swell(a);
    await tick();
    swell(a);
    expect(calls.resume ?? 0).toBe(1);
    expect(calls.suspend ?? 0).toBe(0);
    expect(calls.start ?? 0).toBe(1);
    expect(calls.stop ?? 0).toBe(0);
    a.dispose();
  });

  it("plays the wind through Web Audio, never an <audio> element", async () => {
    // A media element takes Android audio focus and pauses other apps' music.
    const a = new WindAudio();
    swell(a);
    await tick();
    expect(calls.element ?? 0).toBe(0);
    expect(calls.play ?? 0).toBe(0);
    expect(calls.start ?? 0).toBe(1);
    a.dispose();
  });

  it("plays nothing without a track (no synthesized wind)", () => {
    const a = new WindAudio();
    swell(a, "");
    expect(calls.resume ?? 0).toBe(0);
    expect(calls.play ?? 0).toBe(0);
    expect(calls.start ?? 0).toBe(0);
    a.dispose();
  });

  it("changes TEMPO with a stretched buffer, never an <audio> element", async () => {
    const a = new WindAudio();
    clock += 1;
    a.update(frame(0));
    await tick();
    expect(sources.length).toBe(1);
    expect(calls.stretch ?? 0).toBe(0);
    clock += 1;
    a.update({ ...frame(0), speed: 1.5 });
    await tick();
    expect(sources.length).toBe(2);
    expect(calls.stretch ?? 0).toBe(1);
    expect(sources[1].buffer).not.toBe(sources[0].buffer);
    // The same tempo again changes nothing.
    clock += 1;
    a.update({ ...frame(0), speed: 1.51 });
    await tick();
    expect(sources.length).toBe(2);
    expect(calls.element ?? 0).toBe(0);
    expect(calls.play ?? 0).toBe(0);
    a.dispose();
  });
});
