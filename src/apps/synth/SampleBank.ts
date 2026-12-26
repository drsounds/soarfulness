import { BUILTIN_SAMPLES, isBuiltin, renderBuiltin } from "./builtinSamples";
import { sampleAudio, sampleInfo } from "./sampleStore";

export type LoadedSample = { buffer: AudioBuffer; reversed: AudioBuffer };

/** Decoded samples, ready to play. Reads uploads from the device's storage on first use. */
export class SampleBank {
  private readonly loads = new Map<string, Promise<LoadedSample | null>>();
  private readonly ready = new Map<string, LoadedSample | null>();

  constructor(private readonly ctx: BaseAudioContext) {}

  /**
   * The sample if it is decoded, null if it doesn't exist (deleted on
   * this device), undefined while it is loading. Safe to call every frame.
   */
  peek(id: string): LoadedSample | null | undefined {
    if (!this.ready.has(id)) void this.load(id);
    return this.ready.get(id);
  }

  load(id: string): Promise<LoadedSample | null> {
    let p = this.loads.get(id);
    if (!p) {
      p = this.decode(id)
        .catch((e) => {
          console.error("Could not load sample", id, e);
          return null;
        })
        .then((s) => {
          this.ready.set(id, s);
          return s;
        });
      this.loads.set(id, p);
    }
    return p;
  }

  rootNote(id: string): number {
    return BUILTIN_SAMPLES.find((s) => s.id === id)?.rootNote ?? sampleInfo(id)?.rootNote ?? 60;
  }

  private async decode(id: string): Promise<LoadedSample | null> {
    let buffer: AudioBuffer;
    if (isBuiltin(id)) {
      const data = renderBuiltin(id, this.ctx.sampleRate);
      buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      buffer.copyToChannel(data, 0);
    } else {
      const blob = await sampleAudio(id);
      if (!blob) return null;
      buffer = await this.ctx.decodeAudioData(await blob.arrayBuffer());
    }
    const reversed = this.ctx.createBuffer(
      buffer.numberOfChannels,
      buffer.length,
      buffer.sampleRate,
    );
    for (let c = 0; c < buffer.numberOfChannels; c++)
      reversed.copyToChannel(buffer.getChannelData(c).slice().reverse(), c);
    return { buffer, reversed };
  }
}
