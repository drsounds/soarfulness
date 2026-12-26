export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Moves an AudioParam smoothly (no clicks). Skips work when the target hasn't changed. */
export function glide(param: AudioParam, value: number, ctx: BaseAudioContext, tau = 0.015) {
  const p = param as AudioParam & { __target?: number };
  if (p.__target === value) return;
  p.__target = value;
  param.setTargetAtTime(value, ctx.currentTime, tau);
}

/** A dry/wet pair whose loudness stays even while turning the dial (equal power). */
export class DryWet {
  readonly input: GainNode;
  readonly output: GainNode;
  /** Connect the effect between `send` and `ret`. */
  readonly send: GainNode;
  readonly ret: GainNode;
  private readonly dry: GainNode;

  constructor(private readonly ctx: BaseAudioContext) {
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.send = ctx.createGain();
    this.ret = ctx.createGain();
    this.dry = ctx.createGain();
    this.ret.gain.value = 0;
    this.input.connect(this.dry).connect(this.output);
    this.input.connect(this.send);
    this.ret.connect(this.output);
  }

  setMix(mix: number) {
    const m = clamp(mix, 0, 1);
    glide(this.dry.gain, Math.cos((m * Math.PI) / 2), this.ctx, 0.03);
    glide(this.ret.gain, Math.sin((m * Math.PI) / 2), this.ctx, 0.03);
  }

  dispose() {
    for (const n of [this.input, this.output, this.send, this.ret, this.dry]) n.disconnect();
  }
}
