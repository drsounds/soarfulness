import type { ThereminSettings } from "./settings";
import { SoundRig } from "./SoundRig";

/**
 * Starts and stops the theremin's sound. Its own AudioContext like WindAudio and RainAudio, built
 * the first time it is needed and suspended while not playing.
 */
export class ThereminAudio {
  private built: SoundRig | null = null;
  private wanted = false;

  /** The mixing desk while the theremin plays. */
  get rig(): SoundRig | null {
    return this.wanted ? this.built : null;
  }

  start() {
    if (this.wanted) return;
    this.wanted = true;
    this.built ??= build();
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
    const rig = this.built;
    if (!rig) return;
    rig.setLoudness(0);
    // Let the hall ring out before the context sleeps.
    setTimeout(() => {
      if (!this.wanted && rig.ctx.state === "running") void rig.ctx.suspend().catch(() => {});
    }, 4000);
  }

  update(hz: number, gain: number, audible: boolean, s: Readonly<ThereminSettings>) {
    this.rig?.update(hz, gain, audible, s);
  }

  dispose() {
    this.stop();
    this.built?.dispose();
    this.built = null;
  }

  private readonly resume = () => {
    const ctx = this.built?.ctx;
    if (this.wanted && ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  };
}

function build(): SoundRig | null {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctx ? new SoundRig(new Ctx({ latencyHint: "interactive" })) : null;
}
