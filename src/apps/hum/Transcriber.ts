import weightsUrl from "@spotify/basic-pitch/model/group1-shard1of1.bin?url";
import modelUrl from "@spotify/basic-pitch/model/model.json?url";
import { PITCH_RATE, type PitchReply, type PitchRequest } from "./basicPitchProtocol";
import type { HeardNote } from "./compose";

/** Hears the notes in a recording with Basic Pitch. The worker starts with the first recording. */
export class Transcriber {
  private worker: Worker | null = null;
  private fail: ((e: Error) => void) | null = null;

  async notesIn(sound: AudioBuffer, onProgress: (done: number) => void): Promise<HeardNote[]> {
    const samples = await toMono(sound);
    this.worker ??= new Worker(new URL("./basicPitchWorker.ts", import.meta.url), {
      type: "module",
      name: "basic-pitch",
    });
    const { worker } = this;
    try {
      return await new Promise<HeardNote[]>((resolve, reject) => {
        this.fail = reject;
        worker.onmessage = ({ data }: MessageEvent<PitchReply>) => {
          if (data.kind === "progress") onProgress(data.done);
          else if (data.kind === "notes") resolve(data.notes);
          else reject(new Error(data.message));
        };
        worker.onerror = (e) => reject(new Error(e.message || "The worker could not start"));
        const absolute = (url: string) => new URL(url, location.href).href;
        const request: PitchRequest = {
          sound: samples,
          modelUrl: absolute(modelUrl),
          weightsUrl: absolute(weightsUrl),
        };
        worker.postMessage(request, [samples.buffer]);
      });
    } catch (e) {
      // The next phrase gets a fresh start.
      if (this.worker === worker) this.dispose();
      throw e;
    } finally {
      this.fail = null;
    }
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.fail?.(new Error("Stopped"));
  }
}

/** One channel at the rate the model listens at. */
async function toMono(sound: AudioBuffer): Promise<Float32Array<ArrayBuffer>> {
  const length = Math.max(1, Math.ceil(sound.duration * PITCH_RATE));
  const ctx = new OfflineAudioContext(1, length, PITCH_RATE);
  const source = ctx.createBufferSource();
  source.buffer = sound;
  source.connect(ctx.destination);
  source.start();
  return (await ctx.startRendering()).getChannelData(0).slice();
}
