import { clamp, glide } from "./util";

export type RoomShape = {
  /** Time to fall silent (-60 dB), seconds. */
  time: number;
  /** Size of the room, and how fast its treble dies away, 0..1. */
  size: number;
  damping: number;
  /** Seconds before the first echo. */
  preDelay: number;
};

/** Echo lengths in seconds at full size (Freeverb's, which share no common beat). */
const COMBS = [0.0357, 0.0338, 0.0322, 0.0307, 0.029, 0.0269];
const ALLPASSES = [0.0126, 0.01, 0.0077];
/** The right ear's room is a little longer, which is what makes it sound wide. */
const STEREO_OFFSET = 0.0009;

/** Feedback that makes an echo of `delay` seconds fall 60 dB in `time` seconds. */
export function combFeedback(delay: number, time: number): number {
  // Never 1 or more: the echoes would grow for ever.
  return Math.min(0.985, 10 ** ((-3 * delay) / Math.max(0.05, time)));
}

type Comb = { length: number; delay: DelayNode; damp: BiquadFilterNode; feedback: GainNode };

/** An algorithmic room from plain delay lines: parallel damped echoes, then diffusion. */
export class RoomReverb {
  readonly input: GainNode;
  readonly output: ChannelMergerNode;
  private readonly preDelay: DelayNode;
  private readonly combs: Comb[] = [];

  constructor(private readonly ctx: BaseAudioContext) {
    this.input = ctx.createGain();
    this.input.channelCount = 1;
    this.input.channelCountMode = "explicit";
    this.input.gain.value = 0.32;
    this.preDelay = ctx.createDelay(0.6);
    this.input.connect(this.preDelay);
    this.output = ctx.createChannelMerger(2);
    for (const side of [0, 1]) {
      const sum = ctx.createGain();
      for (const base of COMBS) this.combs.push(this.comb(base + side * STEREO_OFFSET, sum));
      const wet = ALLPASSES.reduce<AudioNode>(
        (from, seconds) => this.allpass(from, seconds + side * STEREO_OFFSET),
        sum,
      );
      wet.connect(this.output, 0, side);
    }
  }

  set(s: Readonly<RoomShape>) {
    glide(this.preDelay.delayTime, clamp(s.preDelay, 0, 0.5), this.ctx, 0.05);
    const size = 0.35 + clamp(s.size, 0, 2) * 0.9;
    const cutoff = 16000 * 2 ** (-clamp(s.damping, 0, 1) * 4.5);
    for (const c of this.combs) {
      const length = c.length * size;
      glide(c.delay.delayTime, length, this.ctx, 0.2);
      glide(c.feedback.gain, combFeedback(length, s.time), this.ctx, 0.05);
      glide(c.damp.frequency, cutoff, this.ctx, 0.05);
    }
  }

  dispose() {
    this.input.disconnect();
    this.preDelay.disconnect();
    this.output.disconnect();
    for (const c of this.combs) c.feedback.disconnect();
  }

  private comb(length: number, out: AudioNode): Comb {
    const delay = this.ctx.createDelay(0.2);
    const damp = this.ctx.createBiquadFilter();
    damp.type = "lowpass";
    // No resonant bump: with one, the loop could gain at that frequency.
    damp.Q.value = -3.01;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0;
    delay.delayTime.value = length;
    this.preDelay.connect(delay);
    delay.connect(damp).connect(feedback).connect(delay);
    delay.connect(out);
    return { length, delay, damp, feedback };
  }

  private allpass(from: AudioNode, seconds: number): AudioNode {
    const g = 0.5;
    const node = (gain: number) => {
      const n = this.ctx.createGain();
      n.gain.value = gain;
      return n;
    };
    const sum = node(1);
    const out = node(1);
    const back = node(g);
    const through = node(-g);
    const delay = this.ctx.createDelay(0.05);
    delay.delayTime.value = seconds;
    from.connect(sum);
    sum.connect(delay).connect(back).connect(sum);
    sum.connect(through).connect(out);
    delay.connect(out);
    return out;
  }
}
