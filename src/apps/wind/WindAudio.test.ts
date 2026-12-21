import { afterEach, describe, expect, it } from "bun:test";
import { WindAudio, type WindSoundFrame } from "./WindAudio";

// A WebAudio stand-in that counts the calls that start and stop sound: the
// AudioContext's resume/suspend and the recorded track's play/pause.
const calls: Record<string, number> = {};
const count = (k: string) => (calls[k] = (calls[k] ?? 0) + 1);
let clock = 0;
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
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
  createBufferSource = node;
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
g.Audio = class {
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

const frame = (underwater: number, surfaceLevel: number, src = ""): WindSoundFrame => ({
  enabled: true,
  volume: 0.6,
  hearing: { apparent: 8, facing: 0.5, pan: 0 },
  windLevel: 1,
  surfaceLevel,
  underwater,
  src,
});

// One minute of floating on a swell that washes over the camera at each
// crest: under water, back up, surface noise rising and falling.
function swell(a: WindAudio, src = "") {
  for (let i = 0; i < 3600; i++) {
    clock += 1 / 60;
    const d = -0.2 + 0.9 * Math.max(0, Math.sin((2 * Math.PI * clock) / 8)) ** 2;
    a.update(frame(d > 0 ? Math.min(1, d / 0.6) : 0, d < 0 ? 0.01 : 0, src));
  }
}

describe("WindAudio", () => {
  afterEach(() => {
    for (const k of Object.keys(calls)) delete calls[k];
  });

  it("does not stop and restart with the waves (synth)", () => {
    const a = new WindAudio();
    swell(a);
    expect(calls.resume ?? 0).toBe(1);
    expect(calls.suspend ?? 0).toBe(0);
    a.dispose();
  });

  it("does not pause and replay a recorded track with the waves", () => {
    const a = new WindAudio();
    swell(a, "/apps/wind/sounds/wind.mp3");
    expect(calls.play ?? 0).toBe(1);
    expect(calls.pause ?? 0).toBe(0);
    a.dispose();
  });

  it("applies VINDLJUD TEMPO and TONHÖJD to a recorded track", () => {
    const a = new WindAudio();
    const f = {
      ...frame(0, 0, "/apps/wind/sounds/wind.mp3"),
      hearing: { apparent: 0, facing: 0, pan: 0 },
    };
    clock += 1;
    a.update({ ...f, speed: 1.5 });
    const el = (a as unknown as { el: { playbackRate: number; preservesPitch: boolean } }).el;
    expect(el.playbackRate).toBeCloseTo(0.94 * 1.5, 3);
    expect(el.preservesPitch).toBe(true);
    clock += 1;
    a.update({ ...f, speed: 1, pitch: 0.8 });
    expect(el.playbackRate).toBeCloseTo(0.94 * 0.8, 3);
    expect(el.preservesPitch).toBe(false);
    a.dispose();
  });

  it("plays a recorded track at its natural rate and pitch while swinging", () => {
    const a = new WindAudio();
    const f = {
      ...frame(0, 0, "/apps/wind/sounds/wind.mp3"),
      hearing: { apparent: 30, facing: 1, pan: 0 },
      speed: 2,
      pitch: 1.5,
      naturalRate: true,
    };
    clock += 1;
    a.update(f);
    const el = (a as unknown as { el: { playbackRate: number; preservesPitch: boolean } }).el;
    expect(el.playbackRate).toBe(1);
    expect(el.preservesPitch).toBe(true);
    a.dispose();
  });
});
