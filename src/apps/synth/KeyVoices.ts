import { midiToHz } from "@/apps/theremin/music";
import type { SoundRig } from "@/apps/theremin/SoundRig";
import { ToneVoice } from "@/apps/theremin/ToneVoice";
import { glide } from "@/apps/theremin/util";
import type { KeyEvent } from "./KeyBus";
import type { KeySettings } from "./settings";

const MAX_VOICES = 12;

/** The theremin's tone once more for every held key. */
export class KeyVoices {
  private readonly bus: GainNode;
  private readonly held = new Map<number, ToneVoice>();

  constructor(private readonly rig: SoundRig) {
    this.bus = rig.ctx.createGain();
    this.bus.connect(rig.toneBus);
  }

  frame(s: Readonly<KeySettings>) {
    glide(this.bus.gain, s.synthKeysLevel, this.rig.ctx, 0.03);
    for (const [note, voice] of this.held) voice.update(midiToHz(note), this.rig.tone);
  }

  key(e: KeyEvent, s: Readonly<KeySettings>) {
    this.release(e.note, s);
    if (e.type === "off") return;
    // The oldest note gives way when there are too many.
    if (this.held.size >= MAX_VOICES) this.release(this.held.keys().next().value!, s);
    const { ctx } = this.rig;
    const voice = new ToneVoice(ctx, this.bus, this.rig.vibrato);
    voice.update(midiToHz(e.note), this.rig.tone);
    const tau = s.synthKeysAttack / 3000 + 0.002;
    voice.amp.gain.setTargetAtTime(e.velocity * 0.6, ctx.currentTime, tau);
    this.held.set(e.note, voice);
  }

  dispose() {
    for (const voice of this.held.values()) voice.stop(0);
    this.held.clear();
    this.bus.disconnect();
  }

  private release(note: number, s: Readonly<KeySettings>) {
    const voice = this.held.get(note);
    if (!voice) return;
    this.held.delete(note);
    const { currentTime } = this.rig.ctx;
    const tau = Math.max(0.005, s.synthKeysRelease / 4000);
    voice.amp.gain.cancelScheduledValues(currentTime);
    voice.amp.gain.setTargetAtTime(0, currentTime, tau);
    voice.stop(tau * 7);
  }
}
