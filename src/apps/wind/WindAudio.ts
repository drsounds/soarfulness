// VINDLJUD: the wind in the ears, always a recorded wind track from an
// installed app's manifest.json "sounds" list (public/apps/wind ships
// two), picked by the windSoundSource setting ("" = the stock recording,
// see resolveWindTrack in settings.ts). There is no synthesized wind any
// more: the recording plays at its natural pitch, and the wind's strength
// is heard only as volume (louder into the wind and in gusts, quiet in a
// lull). VINDLJUD TEMPO can speed it up or slow it down, pitch kept.
//
// Owns its own small AudioContext like the fireworks sound
// (apps/fireworks/Fireworks.ts), separate from the ambient water track's
// graph. Created lazily the first time it's wanted and suspended again when
// the sound is switched off. A quiet moment (a lull, the camera under a wave)
// only turns gains down: the context and the track keep running.
//
// Graph: track -> gain (wind strength) -> stereo panner (a side wind sits on
// that ear) -> lowpass (muffled under water) -> master (volume dial,
// underwater fade) -> speakers.
//
// The track is a decoded AudioBuffer looped by an AudioBufferSourceNode,
// never an <audio> element. Chromium (Android WebView and Chrome) treats a
// long-playing media element as media playback and takes Android audio
// focus for it, which pauses whatever music or podcast another app is
// playing, and pauses the element again whenever that app takes focus back.
// Plain Web Audio takes no audio focus, so the wind mixes with other apps.
// TEMPO is a pitch-kept time-stretch of the decoded samples (timeStretch.ts),
// made once per 0.05 step and crossfaded in.

import type { WindHearing } from "@/apps/wind/wind";
import { stretchChannel, tempoStep } from "@/apps/wind/timeStretch";

type AudioCtor = typeof AudioContext;
export type WindSoundFrame = {
  /** Wind sound wanted at all (LJUD + VINDLJUD or HÖJDLJUD). */
  enabled: boolean;
  volume: number;
  hearing: WindHearing;
  /** 0..1 how much of the wind is heard (VINDLJUD on and/or altitude breeze). */
  windLevel: number;
  /** 0..1, 1 = fully under water (muffles, and fades toward underwaterLevel). */
  underwater: number;
  /**
   * 0..1: how much of the wind stays audible fully under water (VIND UNDER
   * YTAN). 0 = the wind fades out as the camera goes under. Either way it is
   * only a gain: the sound itself never stops and restarts with the waves.
   */
  underwaterLevel?: number;
  /** VINDLJUD TEMPO, 0.25..3 (1 = natural): the track plays faster or
   *  slower at the same pitch. */
  speed?: number;
  /** The recorded track's URL ("" = nothing to play). */
  src: string;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** How loud the wind is for an apparent wind speed and facing. Pure. */
export function windVoice(apparent: number, facing: number) {
  const s = Math.max(0, apparent);
  // Barely there below ~1.5 m/s, a steady roar by ~25 m/s.
  const loud = clamp(Math.pow(s / 25, 1.3), 0, 1.25);
  const face = 0.72 + 0.28 * clamp(facing, -1, 1);
  return { gain: loud * face };
}

export class WindAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private lp: BiquadFilterNode | null = null;
  /** Sound wanted by the settings (not "momentarily loud enough"). */
  private enabled = false;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  /** Smoothed underwater amount, so a wave washing over the face eases the
   *  muffle in and out instead of snapping with every crest. */
  private uwSmooth = 0;
  private uwAt = -1;
  private unlockBound = false;
  private lastSet = 0;
  // The recorded track, looped into this graph's panner, and which url and
  // tempo step it is for ("" = none).
  private bufSrc: AudioBufferSourceNode | null = null;
  private trackGain: GainNode | null = null;
  private trackKey = "";
  /** Bumped on every track switch, so a decode that finishes late is dropped. */
  private trackToken = 0;
  private readonly decoded = new Map<string, Promise<AudioBuffer | null>>();
  private readonly stretched = new Map<string, AudioBuffer>();

  private readonly onGesture = () => {
    if (this.enabled && this.ctx && this.ctx.state !== "running") {
      this.ctx.resume().catch(() => {
        /* noop */
      });
    }
  };

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;
    const Ctx: AudioCtor | undefined =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctx) return null;
    try {
      const ctx = new Ctx();
      const panner = ctx.createStereoPanner();
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 18000;
      lp.Q.value = 0.5;
      const master = ctx.createGain();
      master.gain.value = 0;
      panner.connect(lp);
      lp.connect(master).connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.panner = panner;
      this.lp = lp;
    } catch {
      return null;
    }
    if (!this.unlockBound) {
      // Browsers only start audio after a user gesture.
      this.unlockBound = true;
      window.addEventListener("pointerdown", this.onGesture, true);
      window.addEventListener("keydown", this.onGesture, true);
      window.addEventListener("touchend", this.onGesture, true);
    }
    return this.ctx;
  }

  /** Fades out and stops the current track (a short crossfade into the next). */
  private dropTrack() {
    this.trackToken++;
    const ctx = this.ctx;
    const src = this.bufSrc;
    const gain = this.trackGain;
    if (ctx && gain) {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      } catch {
        /* noop */
      }
    }
    try {
      src?.stop(ctx ? ctx.currentTime + 0.5 : 0);
    } catch {
      /* noop */
    }
    setTimeout(() => {
      for (const n of [src, gain]) {
        try {
          n?.disconnect();
        } catch {
          /* noop */
        }
      }
    }, 600);
    this.bufSrc = null;
    this.trackGain = null;
    this.trackKey = "";
  }

  private decode(url: string): Promise<AudioBuffer | null> {
    let p = this.decoded.get(url);
    if (!p) {
      const ctx = this.ctx!;
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => {
          this.decoded.delete(url);
          return null;
        });
      this.decoded.set(url, p);
    }
    return p;
  }

  /** The decoded track at a tempo step, pitch kept (made once, then cached). */
  private atTempo(ctx: AudioContext, url: string, buf: AudioBuffer, step: number): AudioBuffer {
    if (step === 1) return buf;
    const key = `${step}|${url}`;
    let out = this.stretched.get(key);
    if (!out) {
      const chans: Float32Array[] = [];
      for (let c = 0; c < buf.numberOfChannels; c++) {
        chans.push(stretchChannel(buf.getChannelData(c), step));
      }
      out = ctx.createBuffer(buf.numberOfChannels, chans[0].length, buf.sampleRate);
      chans.forEach((d, c) => out!.getChannelData(c).set(d));
      // Only the latest tempo is worth keeping around.
      this.stretched.clear();
      this.stretched.set(key, out);
    }
    return out;
  }

  /**
   * Points the recorded-track path at `url` at tempo `speed`: builds (or
   * swaps, crossfading) the looped buffer source feeding the panner.
   */
  private ensureTrack(url: string, speed: number) {
    const step = tempoStep(speed);
    const key = url ? `${step}|${url}` : "";
    if (key === this.trackKey) return;
    this.dropTrack();
    if (!url || !this.ctx || !this.panner) return;
    const ctx = this.ctx;
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.panner);
      this.trackGain = gain;
      this.trackKey = key;
      const token = this.trackToken;
      void this.decode(url).then((buf) => {
        if (!buf || token !== this.trackToken || this.ctx !== ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = this.atTempo(ctx, url, buf, step);
        src.loop = true;
        src.connect(gain);
        src.start();
        this.bufSrc = src;
      });
    } catch {
      /* noop */
    }
  }

  update(f: WindSoundFrame) {
    const speed = clamp(f.speed ?? 1, 0.25, 3);
    const trackAmt =
      windVoice(f.hearing.apparent, f.hearing.facing).gain * clamp(f.windLevel, 0, 1);
    // Only the settings decide whether the graph runs. How loud it is this
    // moment (a lull, a wave washing over the camera) is handled by gains
    // alone: gating on those used to resume/suspend the AudioContext and
    // play()/pause() the track twice per swell, so the wind started and
    // stopped with the waves and the water track stuttered along with it.
    const wanted = f.enabled && f.volume > 0 && f.src !== "";
    if (wanted !== this.enabled) {
      this.enabled = wanted;
      if (this.suspendTimer !== null) {
        clearTimeout(this.suspendTimer);
        this.suspendTimer = null;
      }
      if (wanted) {
        const ctx = this.ensure();
        ctx?.resume().catch(() => {
          /* waits for a gesture */
        });
      } else if (this.ctx && this.ctx.state === "running") {
        const ctx = this.ctx;
        this.master?.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        this.suspendTimer = setTimeout(() => {
          this.suspendTimer = null;
          if (!this.enabled) ctx.suspend().catch(() => undefined);
        }, 900);
      }
    }
    // Point the track at the chosen recording and tempo (first use, a track
    // switch or a TEMPO change). Starting and stopping is the context's
    // resume/suspend above.
    this.ensureTrack(f.enabled ? f.src : "", speed);
    const ctx = this.ctx;
    if (!ctx || !this.enabled || !this.master) return;
    // Parameter changes ~20×/s are plenty and keep the audio thread quiet.
    const now = ctx.currentTime;
    if (now - this.lastSet < 0.05) return;
    const step = this.uwAt < 0 ? 1 : now - this.uwAt;
    this.uwAt = now;
    this.lastSet = now;
    const uwTarget = clamp(f.underwater, 0, 1);
    // Ease the muffle over ~0.4 s (faster going under than coming up, like
    // water closing over the ears and draining off them).
    const uwTau = uwTarget > this.uwSmooth ? 0.25 : 0.5;
    this.uwSmooth += (uwTarget - this.uwSmooth) * (1 - Math.exp(-Math.max(0, step) / uwTau));
    const uw = this.uwSmooth;
    const keep = clamp(f.underwaterLevel ?? 0, 0, 1);
    this.master.gain.setTargetAtTime(clamp(f.volume, 0, 1) * (1 - uw * (1 - keep)), now, 0.12);
    // Under water the wind still sounds muffled, but less closed down when
    // it is kept audible (a dull roar through the water, not a hum).
    this.lp!.frequency.setTargetAtTime(18000 * Math.pow(keep > 0 ? 0.05 : 0.03, uw), now, 0.1);
    this.panner!.pan.setTargetAtTime(clamp(f.hearing.pan, -1, 1) * 0.7, now, 0.25);
    if (this.trackGain) this.trackGain.gain.setTargetAtTime(trackAmt, now, 0.25);
  }

  dispose() {
    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (this.unlockBound && typeof window !== "undefined") {
      window.removeEventListener("pointerdown", this.onGesture, true);
      window.removeEventListener("keydown", this.onGesture, true);
      window.removeEventListener("touchend", this.onGesture, true);
      this.unlockBound = false;
    }
    this.dropTrack();
    this.decoded.clear();
    this.stretched.clear();
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.enabled = false;
  }
}
