import type { HeardNote } from "./compose";

// Messages between Transcriber (page) and basicPitchWorker.ts.

export type PitchRequest = {
  /** Mono sound at PITCH_RATE. */
  sound: Float32Array<ArrayBuffer>;
  modelUrl: string;
  weightsUrl: string;
};

export type PitchReply =
  | { kind: "progress"; done: number }
  | { kind: "notes"; notes: HeardNote[] }
  | { kind: "error"; message: string };

/** The sample rate Basic Pitch was trained on. */
export const PITCH_RATE = 22050;
