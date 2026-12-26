/// <reference lib="webworker" />
import {
  addPitchBendsToNoteEvents,
  BasicPitch,
  noteFramesToTime,
  outputToNotesPoly,
} from "@spotify/basic-pitch";
import * as tf from "@tensorflow/tfjs";
import type { PitchReply, PitchRequest } from "./basicPitchProtocol";
import type { HeardNote } from "./compose";

// Spotify's Basic Pitch, in a worker so that the picture and the sound go on while it listens.
// Everything runs on this device: the only things fetched are the model's own two files.

declare const self: DedicatedWorkerGlobalScope;

// TensorFlow.js asks for `window` when it waits for the graphics card, also in a worker.
Object.assign(self, { window: self });

const ONSET = 0.5;
const FRAME = 0.3;
/** Shortest note, in the model's frames of 12 ms. */
const SHORTEST = 8;
/** The range of a voice, Hz. */
const HIGHEST = 1100;
const LOWEST = 60;
/** The model tells pitches a third of a semitone apart, and counts one too many. */
const BENDS_PER_SEMITONE = 3;
const BEND_OFFSET = 1;

let model: Promise<tf.GraphModel> | null = null;

async function loadModel({ modelUrl, weightsUrl }: PitchRequest): Promise<tf.GraphModel> {
  const get = async (url: string) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r;
  };
  const [json, weightData] = await Promise.all([
    get(modelUrl).then((r) => r.json()),
    get(weightsUrl).then((r) => r.arrayBuffer()),
  ]);
  return tf.loadGraphModel(
    tf.io.fromMemory({
      modelTopology: json.modelTopology,
      weightSpecs: json.weightsManifest[0].weights,
      weightData,
    }),
  );
}

async function listen(request: PitchRequest): Promise<HeardNote[]> {
  model ??= loadModel(request);
  const ready = await model.catch((e) => {
    model = null;
    throw e;
  });
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  // The library leaves its tensors behind.
  tf.engine().startScope();
  try {
    await new BasicPitch(Promise.resolve(ready)).evaluateModel(
      request.sound,
      (f, o, c) => {
        frames.push(...f);
        onsets.push(...o);
        contours.push(...c);
      },
      (done) => reply({ kind: "progress", done }),
    );
  } finally {
    tf.engine().endScope();
  }
  if (frames.length === 0) return [];
  const found = outputToNotesPoly(frames, onsets, ONSET, FRAME, SHORTEST, true, HIGHEST, LOWEST);
  return noteFramesToTime(addPitchBendsToNoteEvents(contours, found)).map((n) => {
    const bends = n.pitchBends ?? [BEND_OFFSET];
    const bend = bends.reduce((a, b) => a + b, 0) / Math.max(1, bends.length);
    return {
      start: n.startTimeSeconds,
      end: n.startTimeSeconds + n.durationSeconds,
      note: n.pitchMidi + (bend - BEND_OFFSET) / BENDS_PER_SEMITONE,
      loudness: n.amplitude,
    };
  });
}

const reply = (message: PitchReply) => self.postMessage(message);

// What fails inside a timer of TensorFlow.js would otherwise leave the page waiting for ever.
self.onunhandledrejection = (e) => reply({ kind: "error", message: String(e.reason) });

self.onmessage = async (e: MessageEvent<PitchRequest>) => {
  try {
    reply({ kind: "notes", notes: await listen(e.data) });
  } catch (error) {
    reply({ kind: "error", message: String(error) });
  }
};
