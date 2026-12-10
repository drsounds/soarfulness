// VINDLJUD: the wind in the ears, in two flavors picked by the
// windSoundSource setting (the VINDLJUD picker in the wind panel):
//
//   ""  — the built-in WebAudio-synthesized wind (a looping pink-noise
//         buffer shaped by bandpass filters), which follows the wind's live
//         speed and direction; kept from the original implementation
//   id  — a recorded wind track from an installed app's manifest.json
//         "sounds" list (public/apps/wind ships two), played as an HTMLAudio
//         element looped into this graph's filters
//
// Owns its own small AudioContext like the fireworks sound
// (apps/fireworks/Fireworks.ts), separate from the ambient water track's
// graph. Created lazily the first time it's wanted and suspended again when
// the sound is switched off. A quiet moment (a lull, the camera under a wave)
// only turns gains down: the context and the recorded track keep running.
//
// Synth graph: one looping noise buffer feeds
//   - a "rush" band (bandpass) whose centre rises with the apparent wind
//     speed — the main body of the wind,
//   - a narrow resonant "whistle" an octave or so above it that only comes
//     in at speed and when the wind meets the face,
//   - a broadband "surface" noise (surf and air just above the water) for
//     HÖJDLJUD's transition out of the water.
// Wind and whistle share a stereo panner, so a side wind sits on that ear.
//
// A recorded track runs through the same panner + lowpass + master (so a
// side wind sits on the same ear as the synth's, the sound still mutes/
// dampens under water and it follows the volume dial) but skips the
// synth-only pieces: its own gain instead follows the wind's strength and
// facing, and it pauses whenever it is not the chosen source or the sound
// itself is off. The HÖJDLJUD surface-noise band still comes from the synth's
// noise buffer in both modes — a recording has no surface-noise layer to
// fake it from.

import type { WindHearing } from "@/apps/wind/wind";

type AudioCtor = typeof AudioContext;

export type WindSoundFrame = {
  /** Wind sound wanted at all (LJUD + VINDLJUD or HÖJDLJUD). */
  enabled: boolean;
  volume: number;
  hearing: WindHearing;
  /** 0..1 how much of the wind is heard (VINDLJUD on and/or altitude breeze). */
  windLevel: number;
  /** 0..1 level of the surface noise (HÖJDLJUD). */
  surfaceLevel: number;
  /** 0..1, 1 = fully under water (muffles, and fades toward underwaterLevel). */
  underwater: number;
  /**
   * 0..1: how much of the wind stays audible fully under water (VIND UNDER
   * YTAN). 0 = the old behaviour, the wind fades out as the camera goes
   * under. Either way it is only a gain: the sound itself never stops and
   * restarts with the waves.
   */
  underwaterLevel?: number;
  /** VINDLJUD TEMPO, 0.25..3 (1 = natural): recorded tracks play faster
   *  or slower at the same pitch; the synthesized wind's rush flutters and
   *  follows the gusts faster or slower. */
  speed?: number;
  /** VINDLJUD TONHÖJD, 0.5..2 (1 = natural): the synthesized wind's bands
   *  move up or down; a recorded track is resampled (also changes tempo). */
  pitch?: number;
  /** Selected source: "" = the synthesized wind, otherwise a track URL. */
  src: string;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Rush gain, rush/whistle centre frequencies for an apparent wind. Pure. */
export function windVoice(apparent: number, facing: number) {
  const s = Math.max(0, apparent);
  // Barely there below ~1.5 m/s, a steady roar by ~25 m/s.
  const loud = clamp(Math.pow(s / 25, 1.3), 0, 1.25);
  const face = 0.72 + 0.28 * clamp(facing, -1, 1);
  const bright = 1 + 0.3 * clamp(facing, -1, 1);
  return {
    gain: loud * face,
    rushHz: clamp((220 + 55 * s) * bright, 120, 5200),
    whistleHz: clamp((700 + 95 * s) * bright, 400, 9000),
    whistleGain: clamp((s - 8) / 22, 0, 1) * clamp(0.4 + 0.6 * facing, 0, 1) * 0.35,
  };
}

/**
 * Overall level (0..1.25) for a recorded track this frame: the same voice
 * curve as the synth's rush gain, so a recording also swells with gusts
 * and falls quiet in a lull just like the synthesized wind does.
 */
function trackGain(apparent: number, facing: number) {
  return windVoice(apparent, facing).gain;
}

/**
 * The recorded-track element's playback rate for an apparent wind: nudges
 * the recording slightly faster as the wind strengthens, in a small range
 * so the pitch shift stays natural.
 */
export function trackRate(apparent: number) {
  return clamp(0.94 + apparent / 400, 0.9, 1.1);
}

export class WindAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rushBp: BiquadFilterNode | null = null;
  private rushGain: GainNode | null = null;
  private whistleBp: BiquadFilterNode | null = null;
  private whistleGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private surfGain: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  /** Sound wanted by the settings (not "momentarily loud enough"). */
  private enabled = false;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  /** Smoothed underwater amount, so a wave washing over the face eases the
   *  muffle in and out instead of snapping with every crest. */
  private uwSmooth = 0;
  private uwAt = -1;
  private unlockBound = false;
  private lastSet = 0;
  // Recorded track playback (see the class comment): an <audio> element
  // looped into this graph's lowpass, and which url it is for ("" = none).
  private el: HTMLAudioElement | null = null;
  private elSrc: MediaElementAudioSourceNode | null = null;
  private elGain: GainNode | null = null;
  private elUrl = "";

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
      // 4 s of pink-ish noise (Paul Kellet's filter), looped.
      const len = Math.floor(ctx.sampleRate * 4);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = buf.getChannelData(c);
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          ch[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
        // Cross-fade the loop seam.
        const fade = Math.floor(ctx.sampleRate * 0.05);
        for (let i = 0; i < fade; i++) {
          const k = i / fade;
          ch[i] = ch[i] * k + ch[len - fade + i] * (1 - k);
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopEnd = (len - Math.floor(ctx.sampleRate * 0.05)) / ctx.sampleRate;

      const rushBp = ctx.createBiquadFilter();
      rushBp.type = "bandpass";
      rushBp.Q.value = 0.9;
      const rushGain = ctx.createGain();
      rushGain.gain.value = 0;
      const whistleBp = ctx.createBiquadFilter();
      whistleBp.type = "bandpass";
      whistleBp.Q.value = 9;
      const whistleGain = ctx.createGain();
      whistleGain.gain.value = 0;
      const panner = ctx.createStereoPanner();

      const surfLp = ctx.createBiquadFilter();
      surfLp.type = "lowpass";
      surfLp.frequency.value = 2600;
      surfLp.Q.value = 0.4;
      const surfHp = ctx.createBiquadFilter();
      surfHp.type = "highpass";
      surfHp.frequency.value = 140;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 18000;
      lp.Q.value = 0.5;
      const master = ctx.createGain();
      master.gain.value = 0;

      src.connect(rushBp).connect(rushGain).connect(panner);
      src.connect(whistleBp).connect(whistleGain).connect(panner);
      panner.connect(lp);
      src.connect(surfHp).connect(surfLp).connect(surfGain).connect(lp);
      lp.connect(master).connect(ctx.destination);
      src.start();

      this.ctx = ctx;
      this.src = src;
      this.master = master;
      this.rushBp = rushBp;
      this.rushGain = rushGain;
      this.whistleBp = whistleBp;
      this.whistleGain = whistleGain;
      this.panner = panner;
      this.surfGain = surfGain;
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

  /**
   * Points the recorded-track path at `url`: builds (or swaps) the looped
   * <audio> element feeding the panner, and pauses the previous one.
   * Returns true when an element for `url` is connected and ready.
   */
  private ensureTrack(url: string): HTMLAudioElement | null {
    const ready = this.elUrl === url && this.el && this.elGain;
    if (ready || (url === "" && this.elUrl === "")) return this.el;
    if (this.el) {
      try {
        this.el.pause();
      } catch {
        /* noop */
      }
      // The element keeps its MediaElementSource for the context's life (a
      // re-sourced element throws), so the old node is left connected to a
      // silent gain instead of being torn apart.
      if (this.elGain) this.elGain.gain.value = 0;
      try {
        this.elGain?.disconnect();
      } catch {
        /* noop */
      }
      try {
        this.elSrc?.disconnect();
      } catch {
        /* noop */
      }
      this.el = null;
      this.elSrc = null;
      this.elGain = null;
      this.elUrl = "";
    }
    if (!url || !this.ctx || !this.panner) return null;
    try {
      const el = new Audio(url);
      el.loop = true;
      el.crossOrigin = "anonymous";
      el.preload = "auto";
      const src = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.panner);
      this.el = el;
      this.elSrc = src;
      this.elGain = gain;
      this.elUrl = url;
      return el;
    } catch {
      return null;
    }
  }

  update(f: WindSoundFrame) {
    const speed = clamp(f.speed ?? 1, 0.25, 3);
    const pitch = clamp(f.pitch ?? 1, 0.5, 2);
    const synth = f.src === "";
    const voice = windVoice(f.hearing.apparent, f.hearing.facing);
    const windAmt = synth ? voice.gain * clamp(f.windLevel, 0, 1) : 0;
    const trackAmt = !synth
      ? trackGain(f.hearing.apparent, f.hearing.facing) * clamp(f.windLevel, 0, 1)
      : 0;
    const surfAmt = clamp(f.surfaceLevel, 0, 1) * 0.55;
    // Only the settings decide whether the graph runs. How loud it is this
    // moment (a lull, a wave washing over the camera, the surface noise band
    // between 0.5 and 4 m) is handled by gains alone. Gating on those used
    // to resume/suspend the AudioContext and play()/pause() the recorded
    // track twice per swell, so the wind started and stopped with the waves
    // and the churn of output streams / media sessions made the water track
    // stutter along with it.
    const wanted = f.enabled && f.volume > 0;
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
    // The recorded path never plays unless a track is the chosen source and
    // the sound is wanted: point the element at it (first use, a track
    // switch or a fallback to the synth), then start/stop it to match.
    const el = this.ensureTrack(f.enabled && !synth ? f.src : "");
    if (el) {
      if (wanted && el.paused) {
        el.play().catch(() => {
          /* waits for a gesture — onGesture retries */
        });
      } else if (!wanted && !el.paused) {
        el.pause();
      }
      // Gusts breathe a little through the rate too.
      // VINDLJUD TEMPO keeps the pitch (time-stretch); TONHÖJD resamples, so
      // a recording can only shift its pitch together with its tempo.
      const pitchOn = Math.abs(pitch - 1) > 0.005;
      if (el.preservesPitch === pitchOn) el.preservesPitch = !pitchOn;
      const rate = clamp(trackRate(f.hearing.apparent) * speed * pitch, 0.0625, 16);
      if (Math.abs(el.playbackRate - rate) > 0.02 * Math.min(1, speed * pitch))
        el.playbackRate = rate;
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
    // Faster tempo = the voice follows gusts quicker, and the noise itself
    // flutters faster (the bandpass centres, i.e. the pitch, stay put).
    const tc = 0.25 / speed;
    if (this.src && Math.abs(this.src.playbackRate.value - speed) > 0.001)
      this.src.playbackRate.setTargetAtTime(speed, now, 0.2);
    this.master.gain.setTargetAtTime(clamp(f.volume, 0, 1) * (1 - uw * (1 - keep)), now, 0.12);
    // Under water the wind still sounds muffled, but less closed down when
    // it is kept audible (a dull roar through the water, not a hum).
    this.lp!.frequency.setTargetAtTime(18000 * Math.pow(keep > 0 ? 0.05 : 0.03, uw), now, 0.1);
    this.rushGain!.gain.setTargetAtTime(windAmt * 0.9, now, tc);
    this.rushBp!.frequency.setTargetAtTime(clamp(voice.rushHz * pitch, 60, 10000), now, tc);
    this.whistleGain!.gain.setTargetAtTime(voice.whistleGain * clamp(f.windLevel, 0, 1), now, tc);
    this.whistleBp!.frequency.setTargetAtTime(clamp(voice.whistleHz * pitch, 200, 16000), now, tc);
    this.panner!.pan.setTargetAtTime(clamp(f.hearing.pan, -1, 1) * 0.7, now, tc);
    this.surfGain!.gain.setTargetAtTime(surfAmt, now, 0.3);
    if (this.elGain) this.elGain.gain.setTargetAtTime(trackAmt, now, tc);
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
    if (this.el) {
      try {
        this.el.pause();
      } catch {
        /* noop */
      }
      this.el = null;
    }
    this.elSrc = null;
    this.elGain = null;
    this.elUrl = "";
    try {
      this.src?.stop();
    } catch {
      /* noop */
    }
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.enabled = false;
  }
}
