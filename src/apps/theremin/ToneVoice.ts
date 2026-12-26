import { clamp, glide } from "./util";
import type { ThereminWave as Wave } from "./settings";

/** Harmonics of a tube theremin: a strong fundamental and a quickly fading, slightly odd tail. */
const THEREMIN_HARMONICS = [0, 1, 0.42, 0.24, 0.1, 0.07, 0.03, 0.02, 0.01];

const waves = new WeakMap<BaseAudioContext, PeriodicWave>();
function setWave(osc: OscillatorNode, wave: Wave) {
  if (wave !== "theremin") {
    osc.type = wave;
    return;
  }
  let w = waves.get(osc.context);
  if (!w) {
    const imag = Float32Array.from(THEREMIN_HARMONICS);
    w = osc.context.createPeriodicWave(new Float32Array(imag.length), imag);
    waves.set(osc.context, w);
  }
  osc.setPeriodicWave(w);
}

export type ToneShape = {
  wave: Wave;
  /** 0..1, like the rest unless noted. */
  brightness: number;
  resonance: number;
  /** The second oscillator's, cents. */
  detune: number;
  /** Level of the oscillator an octave down. */
  sub: number;
};

/** One note: two oscillators and a sub, through a low-pass that follows the pitch. */
export class ToneVoice {
  readonly amp: GainNode;
  private readonly a: OscillatorNode;
  private readonly b: OscillatorNode;
  private readonly sub: OscillatorNode;
  private readonly subGain: GainNode;
  private readonly filter: BiquadFilterNode;
  private wave: Wave | null = null;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
    /** Carries the vibrato, in cents. */
    vibrato: AudioNode,
  ) {
    this.a = ctx.createOscillator();
    this.b = ctx.createOscillator();
    this.sub = ctx.createOscillator();
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0;
    const mix = ctx.createGain();
    mix.gain.value = 0.4;
    this.filter = ctx.createBiquadFilter();
    this.amp = ctx.createGain();
    this.amp.gain.value = 0;
    this.a.connect(mix);
    this.b.connect(mix);
    this.sub.connect(this.subGain).connect(mix);
    mix.connect(this.filter).connect(this.amp).connect(out);
    for (const o of [this.a, this.b, this.sub]) {
      vibrato.connect(o.detune);
      o.start();
    }
  }

  update(hz: number, shape: Readonly<ToneShape>) {
    if (this.wave !== shape.wave) {
      this.wave = shape.wave;
      setWave(this.a, shape.wave);
      setWave(this.b, shape.wave);
    }
    const nyquist = this.ctx.sampleRate / 2;
    const f = clamp(hz, 8, nyquist * 0.9);
    const spread = 2 ** (shape.detune / 1200);
    glide(this.a.frequency, f, this.ctx, 0.006);
    glide(this.b.frequency, Math.min(f * spread, nyquist), this.ctx, 0.006);
    glide(this.sub.frequency, f / 2, this.ctx, 0.006);
    glide(this.subGain.gain, shape.sub, this.ctx, 0.03);
    // 0 % lets only the fundamental through, 100 % everything.
    const cutoff = clamp(f * 2 ** (clamp(shape.brightness, 0, 1) * 6), 40, nyquist * 0.95);
    glide(this.filter.frequency, cutoff, this.ctx, 0.02);
    glide(this.filter.Q, 0.5 + clamp(shape.resonance, 0, 1) * 17, this.ctx, 0.03);
  }

  /** Stops for good, `seconds` from now. */
  stop(seconds: number) {
    const at = this.ctx.currentTime + seconds;
    for (const o of [this.a, this.b, this.sub]) o.stop(at);
    this.a.onended = () => this.amp.disconnect();
  }
}
