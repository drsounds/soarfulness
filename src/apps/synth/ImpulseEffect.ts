import { clamp, DryWet, glide } from "@/apps/theremin/util";
import { noise, normalizeImpulse, shapeImpulse } from "./impulse";
import type { SampleBank } from "./SampleBank";
import { SYNTH_DEFAULTS, type ImpulseSettings } from "./settings";

const FADE = 0.08;
/** Wait for the dials to rest before rebuilding the impulse. */
const SETTLE_SECONDS = 0.18;

/** Convolution: the sound is played "through" noise or any sample, as if it were a room. */
export class ImpulseEffect {
  private readonly mix: DryWet;
  private readonly preDelay: DelayNode;
  private current: { convolver: ConvolverNode; gain: GainNode } | null = null;
  private builtKey = "";
  private pendingKey = "";
  private pendingSince = 0;
  private building = false;
  private disposed = false;

  constructor(
    private readonly ctx: AudioContext,
    private readonly samples: SampleBank,
  ) {
    this.mix = new DryWet(ctx);
    this.preDelay = ctx.createDelay(0.6);
    this.mix.send.connect(this.preDelay);
  }

  get input(): AudioNode {
    return this.mix.input;
  }

  get output(): AudioNode {
    return this.mix.output;
  }

  frame(s: Readonly<ImpulseSettings>, time: number) {
    this.mix.setMix(s.synthIrMix);
    glide(this.preDelay.delayTime, clamp(s.synthIrPreDelay / 1000, 0, 0.5), this.ctx, 0.05);
    const key = [
      s.synthIrSource,
      s.synthIrSource === "sample" ? s.synthIrSample : s.synthIrNoise,
      s.synthIrLength,
      s.synthIrDecay,
      s.synthIrDamping,
      s.synthIrReverse,
    ].join("|");
    if (key === this.builtKey || this.building) return;
    if (key !== this.pendingKey) {
      this.pendingKey = key;
      this.pendingSince = time;
    }
    if (this.current && time - this.pendingSince < SETTLE_SECONDS) return;
    this.building = true;
    void this.build({ ...s })
      .catch((e) => console.error("[synth] the impulse could not be built", e))
      .finally(() => {
        this.builtKey = key;
        this.building = false;
      });
  }

  dispose() {
    this.disposed = true;
    this.current?.gain.disconnect();
    this.preDelay.disconnect();
    this.mix.dispose();
  }

  private async build(s: Readonly<ImpulseSettings>) {
    const { ctx } = this;
    const { sampleRate } = ctx;
    let raw: Float32Array[];
    const sample =
      s.synthIrSource === "sample"
        ? ((await this.samples.load(s.synthIrSample)) ??
          (await this.samples.load(SYNTH_DEFAULTS.synthIrSample)))
        : null;
    if (this.disposed) return;
    if (sample) {
      const { buffer } = sample;
      raw = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) =>
        buffer.getChannelData(c),
      );
    } else {
      const length = Math.ceil(clamp(s.synthIrLength, 0.02, 10) * sampleRate);
      raw = [noise(s.synthIrNoise, length, 11), noise(s.synthIrNoise, length, 23)];
    }
    const channels = raw.map((c) => shapeImpulse(c, s, sampleRate));
    normalizeImpulse(channels);
    const buffer = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((c, i) => buffer.copyToChannel(c, i));

    // Crossfade to a fresh convolver: swapping the buffer of a running one clicks.
    const convolver = new ConvolverNode(ctx, { buffer, disableNormalization: true });
    const gain = ctx.createGain();
    gain.gain.value = 0;
    this.preDelay.connect(convolver).connect(gain).connect(this.mix.ret);
    gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 3);
    const old = this.current;
    this.current = { convolver, gain };
    if (old) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
      setTimeout(() => {
        old.convolver.disconnect();
        old.gain.disconnect();
        if (!this.disposed) this.preDelay.disconnect(old.convolver);
      }, FADE * 3000);
    }
  }
}
