/** Echo lengths in seconds at full size (Freeverb's, which share no common beat). */
const COMBS = [0.0357, 0.0338, 0.0322, 0.0307, 0.029, 0.0269];
const ALLPASSES = [0.0126, 0.01, 0.0077];
/** A large, soft hall: time to fall silent (-60 dB) in seconds, room size, damping cutoff in Hz. */
const TIME = 4.5;
const SIZE = 1.15;
const DAMPING = 5000;
const PRE_DELAY = 0.025;
/** The right ear's room is a little longer, which is what makes it sound wide. */
const STEREO_OFFSET = 0.0009;

/** Feedback that makes an echo of `delay` seconds fall 60 dB in `time` seconds. */
export function combFeedback(delay: number, time: number): number {
  // Never 1 or more: the echoes would grow for ever.
  return Math.min(0.985, 10 ** ((-3 * delay) / Math.max(0.05, time)));
}

/** An algorithmic room from plain delay lines: parallel damped echoes, then diffusion. */
export class RoomReverb {
  readonly input: GainNode;
  readonly output: ChannelMergerNode;
  private readonly preDelay: DelayNode;
  private readonly feedbacks: GainNode[] = [];

  constructor(private readonly ctx: BaseAudioContext) {
    this.input = ctx.createGain();
    this.input.channelCount = 1;
    this.input.channelCountMode = "explicit";
    this.input.gain.value = 0.32;
    this.preDelay = ctx.createDelay(0.1);
    this.preDelay.delayTime.value = PRE_DELAY;
    this.input.connect(this.preDelay);
    this.output = ctx.createChannelMerger(2);
    for (const side of [0, 1]) {
      const sum = ctx.createGain();
      for (const base of COMBS) this.comb((base + side * STEREO_OFFSET) * SIZE, sum);
      const wet = ALLPASSES.reduce<AudioNode>(
        (from, seconds) => this.allpass(from, seconds + side * STEREO_OFFSET),
        sum,
      );
      wet.connect(this.output, 0, side);
    }
  }

  dispose() {
    this.input.disconnect();
    this.preDelay.disconnect();
    this.output.disconnect();
    for (const f of this.feedbacks) f.disconnect();
  }

  private comb(length: number, out: AudioNode) {
    const delay = this.ctx.createDelay(0.2);
    const damp = this.ctx.createBiquadFilter();
    damp.type = "lowpass";
    // No resonant bump: with one, the loop could gain at that frequency.
    damp.Q.value = -3.01;
    damp.frequency.value = DAMPING;
    const feedback = this.ctx.createGain();
    feedback.gain.value = combFeedback(length, TIME);
    delay.delayTime.value = length;
    this.preDelay.connect(delay);
    delay.connect(damp).connect(feedback).connect(delay);
    delay.connect(out);
    this.feedbacks.push(feedback);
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
