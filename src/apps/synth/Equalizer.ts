import { clamp, glide } from "@/apps/theremin/util";
import { EQ_BANDS, type EqualizerSettings } from "./settings";

/** A low cut and five bands in series. Also used offline, to draw the curve in the settings. */
export class Equalizer {
  readonly input: BiquadFilterNode;
  readonly output: BiquadFilterNode;
  private readonly bands: BiquadFilterNode[];

  constructor(private readonly ctx: BaseAudioContext) {
    this.input = ctx.createBiquadFilter();
    this.input.type = "highpass";
    this.input.Q.value = 0;
    this.bands = EQ_BANDS.map((b) => {
      const f = ctx.createBiquadFilter();
      f.type = b.type;
      f.frequency.value = b.hz;
      f.Q.value = 0.9;
      return f;
    });
    this.output = this.bands.reduce((from, to) => {
      from.connect(to);
      return to;
    }, this.input);
  }

  /** `now` sets values at once instead of gliding there (offline use). */
  set(s: Readonly<EqualizerSettings>, now = false) {
    const cut = clamp(s.synthEqLowCut, 10, 2000);
    if (now) this.input.frequency.value = cut;
    else glide(this.input.frequency, cut, this.ctx, 0.03);
    this.bands.forEach((f, i) => {
      const db = clamp(s[EQ_BANDS[i].key], -40, 24);
      if (now) f.gain.value = db;
      else glide(f.gain, db, this.ctx, 0.03);
    });
  }

  /** Total gain in dB at each frequency. */
  response(hz: Float32Array<ArrayBuffer>): number[] {
    const magnitude = new Float32Array(hz.length);
    const phase = new Float32Array(hz.length);
    const total = new Array<number>(hz.length).fill(0);
    for (const f of [this.input, ...this.bands]) {
      f.getFrequencyResponse(hz, magnitude, phase);
      magnitude.forEach((m, i) => (total[i] += 20 * Math.log10(Math.max(1e-5, m))));
    }
    return total;
  }

  dispose() {
    for (const f of [this.input, ...this.bands]) f.disconnect();
  }
}
