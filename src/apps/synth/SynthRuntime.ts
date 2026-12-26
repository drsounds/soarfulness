import { PLAIN_SOUND, type SoundRig } from "@/apps/theremin/SoundRig";
import { thereminStage } from "@/apps/theremin/thereminStage";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { ComputerKeys } from "./ComputerKeys";
import { Equalizer } from "./Equalizer";
import { readGestures } from "./gestures";
import { GrainCloud } from "./GrainCloud";
import { ImpulseEffect } from "./ImpulseEffect";
import type { KeyEvent } from "./KeyBus";
import { KeyVoices } from "./KeyVoices";
import { SampleBank } from "./SampleBank";
import { SYNTH_DEFAULTS, type SynthSettings } from "./settings";
import { synthKeys } from "./synthKeys";

const EQUALIZER = "equalizer";
const IMPULSE = "impulse";

/** Everything that lives on one theremin's mixing desk. */
type Parts = {
  rig: SoundRig;
  grains: GrainCloud;
  keys: KeyVoices;
  equalizer: Equalizer;
  impulse: ImpulseEffect;
  impulseIn: boolean;
};

/**
 * The synthesizer: hooks into the theremin's sound (thereminStage) while it plays, and shapes it.
 * Switched off, the theremin is back to its plain voice.
 */
export class SynthRuntime implements AppRuntime<SynthSettings> {
  private parts: Parts | null = null;
  private settings: Readonly<SynthSettings> = SYNTH_DEFAULTS;
  private playing = false;
  private readonly computer = new ComputerKeys(synthKeys);
  private readonly unsubscribe = synthKeys.subscribe((e) => this.onKey(e));

  constructor() {
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  frame(frame: FrameContext, user: Readonly<SynthSettings>) {
    const { rig } = thereminStage;
    if (!rig) return this.rest();
    if (this.parts?.rig !== rig) {
      this.unplug();
      this.parts = plug(rig);
    }
    this.playing = true;
    const { grains, keys, equalizer, impulse } = this.parts!;

    const pushes = readGestures(thereminStage.hands, user);
    const s: SynthSettings = { ...user };
    if (pushes.grainSize !== undefined) s.synthGrainSize = 20 + pushes.grainSize * 480;
    if (pushes.grainPosition !== undefined) s.synthGrainPosition = pushes.grainPosition;
    s.synthGrainLevel += (1 - Math.min(1, s.synthGrainLevel)) * (pushes.grainLevel ?? 0);
    s.synthIrMix += (1 - Math.min(1, s.synthIrMix)) * (pushes.impulse ?? 0);
    this.settings = s;

    rig.shape = {
      toneLevel: s.synthToneLevel,
      resonance: s.synthResonance,
      drive: s.synthDrive,
      detune: s.synthDetune,
      sub: s.synthSub,
      vibratoHz: s.synthVibratoRate,
      room: {
        time: s.synthRoomTime,
        size: s.synthRoomSize,
        damping: s.synthRoomDamping,
        preDelay: s.synthRoomPreDelay / 1000,
      },
      pushBrightness: pushes.brightness ?? 0,
      pushVibrato: pushes.vibrato ?? 0,
      pushReverb: pushes.reverb ?? 0,
    };
    equalizer.set(s);
    // Convolution is the costly one: only in the chain when it is heard, or a gesture may ask.
    const targets = [s.synthPinchPitch, s.synthPinchVolume, s.synthTiltPitch];
    const wanted = user.synthIrMix > 0 || targets.includes("impulse");
    if (wanted !== this.parts!.impulseIn) {
      this.parts!.impulseIn = wanted;
      if (wanted) rig.addEffect({ id: IMPULSE, order: 20, ...ends(impulse) });
      else rig.removeEffect(IMPULSE);
    }
    if (wanted) impulse.frame(s, frame.time);

    this.computer.base = s.synthKeysBase;
    this.computer.listen(s.synthKeysOn);
    keys.frame(s);
    grains.frame(
      thereminStage.hz,
      thereminStage.gain,
      s,
      frame.dt,
      frame.lowEnd,
      pushes.grainPosition !== undefined,
    );
  }

  shutdown() {
    this.rest();
    this.unplug();
  }

  dispose() {
    this.shutdown();
    this.unsubscribe();
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** The theremin is off: let go of the keys, but keep what is built for the next time. */
  private rest() {
    if (!this.playing) return;
    this.releaseKeys();
    this.computer.listen(false);
    this.parts?.grains.silence();
    this.playing = false;
  }

  private releaseKeys() {
    synthKeys.releaseAll("computer");
    synthKeys.releaseAll("screen");
  }

  private unplug() {
    if (!this.parts) return;
    const { rig, grains, keys, equalizer, impulse } = this.parts;
    this.parts = null;
    rig.shape = PLAIN_SOUND;
    rig.removeEffect(EQUALIZER);
    rig.removeEffect(IMPULSE);
    grains.dispose();
    keys.dispose();
    equalizer.dispose();
    impulse.dispose();
  }

  private onKey(e: KeyEvent) {
    // A key let go after the theremin stopped must still end its note.
    if (!this.parts || (!this.playing && e.type === "on")) return;
    this.parts.keys.key(e, this.settings);
    this.parts.grains.key(e, this.settings);
  }

  /** A key held while the page goes away never gets its key up. */
  private readonly onVisibility = () => {
    if (document.hidden) this.releaseKeys();
  };
}

const ends = ({ input, output }: { input: AudioNode; output: AudioNode }) => ({ input, output });

function plug(rig: SoundRig): Parts {
  const samples = new SampleBank(rig.ctx);
  const equalizer = new Equalizer(rig.ctx);
  rig.addEffect({ id: EQUALIZER, order: 10, ...ends(equalizer) });
  return {
    rig,
    grains: new GrainCloud(rig, samples),
    keys: new KeyVoices(rig),
    equalizer,
    impulse: new ImpulseEffect(rig.ctx, samples),
    impulseIn: false,
  };
}
