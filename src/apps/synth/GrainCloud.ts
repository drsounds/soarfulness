import { midiToHz } from "@/apps/theremin/music";
import type { SoundRig } from "@/apps/theremin/SoundRig";
import { clamp, glide } from "@/apps/theremin/util";
import { GRAIN_WINDOW, overlapGain, planGrain } from "./grain";
import type { KeyEvent } from "./KeyBus";
import type { LoadedSample, SampleBank } from "./SampleBank";
import { SYNTH_DEFAULTS, type SynthSettings } from "./settings";

/** Grains are scheduled this far ahead, so a slow frame doesn't leave a hole in the sound. */
const LOOKAHEAD = 0.1;
const MAX_LIVE_GRAINS = { normal: 220, lowEnd: 80 };
const FALLBACK_SAMPLE = SYNTH_DEFAULTS.synthGrainSample;

type GrainVoice = {
  hz: number;
  out: GainNode;
  /** AudioContext time of the next grain. */
  next: number;
  /** Set when the key is let go: no new grains after this. */
  until: number;
};

/**
 * Granular synthesis: the theremin's pitch (and every held key) is played as a cloud of tiny
 * overlapping pieces of a sample.
 */
export class GrainCloud {
  private readonly level: GainNode;
  private readonly keysBus: GainNode;
  private readonly lead: GrainVoice;
  private readonly keys = new Map<number, GrainVoice>();
  private readonly fading: GrainVoice[] = [];
  private live = 0;
  private drift = 0;

  constructor(
    private readonly rig: SoundRig,
    private readonly samples: SampleBank,
  ) {
    const { ctx } = rig;
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.level.connect(rig.sources);
    this.keysBus = ctx.createGain();
    this.keysBus.connect(this.level);
    this.lead = this.voice(this.level, 220);
  }

  /** `steered`: a gesture holds the read head still. */
  frame(
    hz: number,
    gain: number,
    s: Readonly<SynthSettings>,
    dt: number,
    lowEnd: boolean,
    steered: boolean,
  ) {
    const { ctx } = this.rig;
    glide(this.level.gain, s.synthGrainLevel ** 1.5, ctx, 0.03);
    glide(this.keysBus.gain, s.synthKeysLevel, ctx, 0.03);
    glide(this.lead.out.gain, gain, ctx, 0.012);
    this.lead.hz = hz;

    // A steered position is exact; otherwise the head also drifts, looping around the sample.
    this.drift = steered ? 0 : (this.drift + s.synthGrainDrift * dt) % 1;
    const head = (((s.synthGrainPosition + this.drift) % 1) + 1) % 1;

    for (let i = this.fading.length - 1; i >= 0; i--)
      if (ctx.currentTime > this.fading[i].until) this.fading.splice(i, 1)[0].out.disconnect();
    if (s.synthGrainLevel <= 0) return;
    // A sample deleted since falls back to the built-in one.
    const wanted = this.samples.peek(s.synthGrainSample);
    const sample = wanted === null ? this.samples.peek(FALLBACK_SAMPLE) : wanted;
    if (!sample) return;
    const rootHz = midiToHz(this.samples.rootNote(wanted ? s.synthGrainSample : FALLBACK_SAMPLE));
    const max = lowEnd ? MAX_LIVE_GRAINS.lowEnd : MAX_LIVE_GRAINS.normal;
    if (gain > 0) this.schedule(this.lead, s, sample, head, rootHz, max);
    for (const v of this.keys.values()) this.schedule(v, s, sample, head, rootHz, max);
    for (const v of this.fading) this.schedule(v, s, sample, head, rootHz, max);
  }

  key(e: KeyEvent, s: Readonly<SynthSettings>) {
    this.release(e.note, s);
    if (e.type === "off") return;
    const { ctx } = this.rig;
    const v = this.voice(this.keysBus, midiToHz(e.note));
    v.out.gain.setTargetAtTime(e.velocity * 0.7, ctx.currentTime, s.synthKeysAttack / 3000 + 0.002);
    this.keys.set(e.note, v);
  }

  silence() {
    glide(this.lead.out.gain, 0, this.rig.ctx, 0.02);
  }

  dispose() {
    this.level.disconnect();
  }

  private voice(out: AudioNode, hz: number): GrainVoice {
    const gain = this.rig.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    return { hz, out: gain, next: 0, until: Infinity };
  }

  private release(note: number, s: Readonly<SynthSettings>) {
    const v = this.keys.get(note);
    if (!v) return;
    this.keys.delete(note);
    const { currentTime } = this.rig.ctx;
    const tau = Math.max(0.005, s.synthKeysRelease / 4000);
    v.out.gain.cancelScheduledValues(currentTime);
    v.out.gain.setTargetAtTime(0, currentTime, tau);
    v.until = currentTime + tau * 6;
    this.fading.push(v);
  }

  private schedule(
    v: GrainVoice,
    s: Readonly<SynthSettings>,
    sample: LoadedSample,
    head: number,
    rootHz: number,
    max: number,
  ) {
    const now = this.rig.ctx.currentTime;
    const gap = 1 / clamp(s.synthGrainDensity, 0.5, 100);
    if (v.next < now) v.next = now + 0.002;
    // A lowered density takes effect at once, not after a long wait set by the old one.
    if (v.next > now + gap + LOOKAHEAD) v.next = now + gap;
    const volume = overlapGain(s);
    while (v.next < Math.min(now + LOOKAHEAD, v.until)) {
      if (this.live < max) this.play(v, s, sample, head, rootHz, volume);
      // Not quite evenly spaced: a perfect grid would add a buzz at the density's own pitch.
      v.next += gap * (0.75 + Math.random() * 0.5);
    }
  }

  private play(
    v: GrainVoice,
    s: Readonly<SynthSettings>,
    sample: LoadedSample,
    head: number,
    rootHz: number,
    volume: number,
  ) {
    const { ctx } = this.rig;
    const g = planGrain(s, sample.buffer.duration, head, v.hz / rootHz, Math.random);
    const source = ctx.createBufferSource();
    source.buffer = g.reversed ? sample.reversed : sample.buffer;
    source.playbackRate.value = g.rate;
    const envelope = ctx.createGain();
    envelope.gain.value = 0;
    envelope.gain.setValueCurveAtTime(
      GRAIN_WINDOW.map((x) => x * volume),
      v.next,
      g.duration,
    );
    const pan = ctx.createStereoPanner();
    pan.pan.value = g.pan;
    source.connect(envelope).connect(pan).connect(v.out);
    source.start(v.next, g.offset, g.length);
    this.live++;
    source.onended = () => {
      this.live--;
      pan.disconnect();
    };
  }
}
