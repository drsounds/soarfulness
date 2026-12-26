import { RoomReverb, type RoomShape } from "./RoomReverb";
import type { ThereminSettings } from "./settings";
import { ToneVoice, type ToneShape } from "./ToneVoice";
import { clamp, DryWet, glide } from "./util";

const VIBRATO_CENTS = 50;
/** Without a new frame for this long (a hidden tab, a long hitch) the note dies away by itself. */
const HOLD_SECONDS = 0.5;

/** The parts of the sound the theremin's own dials don't reach. Another app may change them. */
export type SoundShape = Omit<ToneShape, "wave" | "brightness"> & {
  toneLevel: number;
  /** Overdrive of the tone, 0..1. */
  drive: number;
  vibratoHz: number;
  room: RoomShape;
  /** How far a gesture pushes these from where their dial stands to the top, 0..1. */
  pushBrightness: number;
  pushVibrato: number;
  pushReverb: number;
};

export const PLAIN_SOUND: Readonly<SoundShape> = {
  toneLevel: 1,
  resonance: 0,
  drive: 0,
  detune: 5,
  sub: 0.12,
  vibratoHz: 5,
  room: { time: 4.5, size: 0.9, damping: 0.35, preDelay: 0.025 },
  pushBrightness: 0,
  pushVibrato: 0,
  pushReverb: 0,
};

type Effect = { id: string; order: number; input: AudioNode; output: AudioNode };

const push = (value: number, by: number) => value + (1 - value) * by;

/**
 * The mixing desk, and the theremin's own voice on it.
 *
 *   tone bus → drive → level ─┐
 *                    sources ─┴→ [effects, in order] → room → master → limiter → speakers
 */
export class SoundRig {
  /** Other sounds play into this. */
  readonly sources: GainNode;
  /** Tone voices play into this one, so they share the drive and the level. */
  readonly toneBus: GainNode;
  /** Swings by the vibrato's depth in cents: connect it to a detune. */
  readonly vibrato: GainNode;
  /** The tone as it is now, for voices that should sound like the theremin's. */
  tone: ToneShape = { ...PLAIN_SOUND, wave: "theremin", brightness: 0.5 };
  /** Set by another app every frame it wants something else than the plain sound. */
  shape: Readonly<SoundShape> = PLAIN_SOUND;

  private readonly voice: ToneVoice;
  private readonly lfo: OscillatorNode;
  private readonly drive: WaveShaperNode;
  private readonly toneLevel: GainNode;
  private readonly mix: DryWet;
  private readonly room: RoomReverb;
  private readonly master: GainNode;
  private readonly effects: Effect[] = [];
  private driven = 0;

  constructor(readonly ctx: AudioContext) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(ctx.destination);

    this.mix = new DryWet(ctx);
    this.room = new RoomReverb(ctx);
    this.mix.send.connect(this.room.input);
    this.room.output.connect(this.mix.ret);
    this.mix.output.connect(this.master);
    this.sources = ctx.createGain();
    this.sources.connect(this.mix.input);

    this.toneBus = ctx.createGain();
    this.drive = ctx.createWaveShaper();
    this.toneLevel = ctx.createGain();
    this.toneBus.connect(this.drive).connect(this.toneLevel).connect(this.sources);

    this.lfo = ctx.createOscillator();
    this.vibrato = ctx.createGain();
    this.vibrato.gain.value = 0;
    this.lfo.connect(this.vibrato);
    this.lfo.start();
    this.voice = new ToneVoice(ctx, this.toneBus, this.vibrato);
  }

  update(hz: number, gain: number, audible: boolean, s: Readonly<ThereminSettings>) {
    const { ctx, shape } = this;
    this.tone = {
      wave: s.thereminWave,
      brightness: push(s.thereminBrightness, shape.pushBrightness),
      resonance: shape.resonance,
      detune: shape.detune,
      sub: shape.sub,
    };
    glide(this.master.gain, audible ? s.thereminVolume ** 2 : 0, ctx, 0.05);
    glide(this.toneLevel.gain, shape.toneLevel ** 1.5, ctx, 0.03);
    const vibrato = push(s.thereminVibrato, shape.pushVibrato);
    glide(this.vibrato.gain, vibrato * VIBRATO_CENTS, ctx, 0.05);
    glide(this.lfo.frequency, shape.vibratoHz, ctx, 0.05);
    this.setDrive(shape.drive);
    this.mix.setMix(push(s.thereminReverb, shape.pushReverb));
    this.room.set(shape.room);
    this.voice.update(hz, this.tone);
    this.setLoudness(gain);
  }

  setLoudness(gain: number) {
    const now = this.ctx.currentTime;
    const p = this.voice.amp.gain;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(gain, now, 0.015);
    if (gain > 0) p.setTargetAtTime(0, now + HOLD_SECONDS, 0.1);
  }

  /** Puts an effect into the chain, lower `order` first. */
  addEffect(effect: Effect) {
    this.removeEffect(effect.id);
    this.effects.push(effect);
    this.effects.sort((a, b) => a.order - b.order);
    this.rewire();
  }

  /** Takes it out completely, so it costs nothing. */
  removeEffect(id: string) {
    const i = this.effects.findIndex((e) => e.id === id);
    if (i < 0) return;
    this.effects[i].output.disconnect();
    this.effects.splice(i, 1);
    this.rewire();
  }

  dispose() {
    this.voice.stop(0);
    this.lfo.stop();
    this.room.dispose();
    this.mix.dispose();
    void this.ctx.close().catch(() => {});
  }

  private rewire() {
    this.sources.disconnect();
    let tail: AudioNode = this.sources;
    for (const e of this.effects) {
      e.output.disconnect();
      tail.connect(e.input);
      tail = e.output;
    }
    tail.connect(this.mix.input);
  }

  private setDrive(amount: number) {
    if (amount === this.driven) return;
    this.driven = amount;
    const k = clamp(amount, 0, 1) ** 2 * 25;
    if (k === 0) {
      this.drive.curve = null;
      return;
    }
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(k * (i / 512 - 1)) / Math.tanh(k);
    this.drive.oversample = "2x";
    this.drive.curve = curve;
  }
}
