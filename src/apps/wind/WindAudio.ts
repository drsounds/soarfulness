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
// not an <audio> element. Chromium (Android WebView and Chrome) treats a
// long-playing media element as media playback and takes Android audio
// focus for it, which pauses whatever music or podcast another app is
// playing, and pauses the element again whenever that app takes focus back.
// Plain Web Audio takes no audio focus, so the wind mixes with other apps
// the way the old synthesized wind did. Only a TEMPO other than 1 still
// needs an <audio> element (its preservesPitch time-stretch has no Web Audio
// equivalent); that is the one case where another app's audio may pause.

import type { WindHearing } from "@/apps/wind/wind";

type AudioCtor = typeof AudioContext;
type TrackMode = "buffer" | "element";

/** Which kind of player a TEMPO needs: Web Audio (no audio focus) unless the
 *  track must be time-stretched with its pitch kept. Pure. */
export function windTrackMode(speed: number): TrackMode {
  return Math.abs(speed - 1) < 0.001 ? "buffer" : "element";
}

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
  // mode it is for ("" = none). Mode "buffer" (the default, no audio focus)
  // loops a decoded AudioBuffer; "element" is an <audio> element, only used
  // for a TEMPO other than 1 (see the header comment).
  private el: HTMLAudioElement | null = null;
  private elSrc: MediaElementAudioSourceNode | null = null;
  private bufSrc: AudioBufferSourceNode | null = null;
  private elGain: GainNode | null = null;
  private elUrl = "";
  private elMode: TrackMode = "buffer";
  /** Bumped on every track switch, so a decode that finishes late is dropped. */
  private trackToken = 0;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();

  private readonly onGesture = () => {
    if (this.enabled && this.ctx && this.ctx.state !== "running") {
      this.ctx.resume().catch(() => {
        /* noop */
      });
      this.el?.play().catch(() => undefined);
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

  /** Stops and disconnects the current track, whichever kind it is. */
  private dropTrack() {
    this.trackToken++;
    if (this.el) {
      try {
        this.el.pause();
      } catch {
        /* noop */
      }
    }
    if (this.bufSrc) {
      try {
        this.bufSrc.stop();
      } catch {
        /* noop */
      }
    }
    // An element keeps its MediaElementSource for the context's life (a
    // re-sourced element throws), so the old node is left on a silent gain
    // instead of being torn apart.
    if (this.elGain) this.elGain.gain.value = 0;
    for (const n of [this.elGain, this.elSrc, this.bufSrc]) {
      try {
        n?.disconnect();
      } catch {
        /* noop */
      }
    }
    this.el = null;
    this.elSrc = null;
    this.bufSrc = null;
    this.elGain = null;
    this.elUrl = "";
  }

  private decode(url: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(url);
    if (!p) {
      const ctx = this.ctx!;
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => {
          this.buffers.delete(url);
          return null;
        });
      this.buffers.set(url, p);
    }
    return p;
  }

  /**
   * Points the recorded-track path at `url` played as `mode`: builds (or
   * swaps) the looped player feeding the panner and stops the previous one.
   * Returns the <audio> element in "element" mode (null otherwise).
   */
  private ensureTrack(url: string, mode: TrackMode): HTMLAudioElement | null {
    const same = this.elUrl === url && this.elMode === mode && this.elGain;
    if (same || (url === "" && this.elUrl === "")) return this.el;
    this.dropTrack();
    if (!url || !this.ctx || !this.panner) return null;
    const ctx = this.ctx;
    const panner = this.panner;
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(panner);
      this.elGain = gain;
      this.elUrl = url;
      this.elMode = mode;
      if (mode === "element") {
        const el = new Audio(url);
        el.loop = true;
        el.crossOrigin = "anonymous";
        el.preload = "auto";
        const src = ctx.createMediaElementSource(el);
        src.connect(gain);
        this.el = el;
        this.elSrc = src;
        return el;
      }
      const token = this.trackToken;
      void this.decode(url).then((buf) => {
        if (!buf || token !== this.trackToken || this.ctx !== ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(gain);
        src.start();
        this.bufSrc = src;
      });
      return null;
    } catch {
      return null;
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
    // Point the element at the chosen track (first use or a track switch),
    // then start/stop it to match the settings.
    const el = this.ensureTrack(f.enabled ? f.src : "", windTrackMode(speed));
    if (el) {
      if (wanted && el.paused) {
        el.play().catch(() => {
          /* waits for a gesture — onGesture retries */
        });
      } else if (!wanted && !el.paused) {
        el.pause();
      }
      // Natural pitch always: TEMPO time-stretches, the pitch stays put.
      if (!el.preservesPitch) el.preservesPitch = true;
      if (Math.abs(el.playbackRate - speed) > 0.001) el.playbackRate = speed;
    }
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
    if (this.elGain) this.elGain.gain.setTargetAtTime(trackAmt, now, 0.25);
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
    this.buffers.clear();
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.enabled = false;
  }
}
