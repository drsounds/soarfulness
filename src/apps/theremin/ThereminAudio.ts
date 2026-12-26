import { RoomReverb } from "./RoomReverb";
import type { ThereminSettings } from "./settings";
import { ToneVoice } from "./ToneVoice";
import { glide } from "./util";

const VIBRATO_HZ = 5;
const VIBRATO_CENTS = 50;
/** Without a new frame for this long (a hidden tab, a long hitch) the note dies away by itself. */
const HOLD_SECONDS = 0.5;

type Graph = {
  ctx: AudioContext;
  voice: ToneVoice;
  vibrato: GainNode;
  dry: GainNode;
  wet: GainNode;
  reverb: RoomReverb;
  master: GainNode;
};

/**
 * The theremin's sound: one voice through a soft hall and a limiter. Its own AudioContext like
 * WindAudio and RainAudio, built the first time it is needed and suspended while not playing.
 */
export class ThereminAudio {
  private graph: Graph | null = null;
  private wanted = false;

  start() {
    if (this.wanted) return;
    this.wanted = true;
    this.graph ??= build();
    // Browsers only start audio after a user gesture.
    window.addEventListener("pointerdown", this.resume, true);
    window.addEventListener("touchend", this.resume, true);
    window.addEventListener("keydown", this.resume, true);
    this.resume();
  }

  stop() {
    if (!this.wanted) return;
    this.wanted = false;
    window.removeEventListener("pointerdown", this.resume, true);
    window.removeEventListener("touchend", this.resume, true);
    window.removeEventListener("keydown", this.resume, true);
    const g = this.graph;
    if (!g) return;
    this.setLoudness(g, 0);
    // Let the hall ring out before the context sleeps.
    setTimeout(() => {
      if (!this.wanted && g.ctx.state === "running") void g.ctx.suspend().catch(() => {});
    }, 4000);
  }

  update(hz: number, gain: number, audible: boolean, s: Readonly<ThereminSettings>) {
    const g = this.graph;
    if (!g || !this.wanted) return;
    const { ctx } = g;
    glide(g.master.gain, audible ? s.thereminVolume ** 2 : 0, ctx, 0.05);
    glide(g.vibrato.gain, s.thereminVibrato * VIBRATO_CENTS, ctx, 0.05);
    glide(g.dry.gain, Math.cos((s.thereminReverb * Math.PI) / 2), ctx, 0.05);
    glide(g.wet.gain, Math.sin((s.thereminReverb * Math.PI) / 2), ctx, 0.05);
    g.voice.update(hz, { wave: s.thereminWave, brightness: s.thereminBrightness });
    this.setLoudness(g, gain);
  }

  dispose() {
    this.stop();
    const g = this.graph;
    this.graph = null;
    if (!g) return;
    g.voice.stop(0);
    g.reverb.dispose();
    void g.ctx.close().catch(() => {});
  }

  private setLoudness({ ctx, voice }: Graph, gain: number) {
    const now = ctx.currentTime;
    const p = voice.amp.gain;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(gain, now, 0.015);
    if (gain > 0) p.setTargetAtTime(0, now + HOLD_SECONDS, 0.1);
  }

  private readonly resume = () => {
    const ctx = this.graph?.ctx;
    if (this.wanted && ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  };
}

function build(): Graph | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx({ latencyHint: "interactive" });
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(limiter).connect(ctx.destination);
  const source = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const reverb = new RoomReverb(ctx);
  source.connect(dry).connect(master);
  source.connect(reverb.input);
  reverb.output.connect(wet).connect(master);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = VIBRATO_HZ;
  const vibrato = ctx.createGain();
  vibrato.gain.value = 0;
  lfo.connect(vibrato);
  lfo.start();
  return { ctx, voice: new ToneVoice(ctx, source, vibrato), vibrato, dry, wet, reverb, master };
}
