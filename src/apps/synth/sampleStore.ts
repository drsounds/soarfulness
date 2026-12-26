import { useSyncExternalStore } from "react";
import { hzToMidi } from "@/apps/theremin/music";
import { detectPitch } from "./detectPitch";
import { sampleDb } from "./sampleDb";
import { encodeWav, interleave16 } from "./wav";

/** Longer uploads keep their first half minute: grains and impulses only need short sounds. */
export const MAX_SAMPLE_SECONDS = 30;
export const MAX_SAMPLE_BYTES = 60 * 1024 * 1024;

export type StoredSample = {
  id: string;
  name: string;
  audio: Blob;
  /** Seconds. */
  duration: number;
  /** MIDI note the sample sounds at when played back unchanged. */
  rootNote: number;
  createdAt: number;
};
export type SampleInfo = Omit<StoredSample, "audio">;

let list: readonly SampleInfo[] = [];
let loaded = false;
const NONE: readonly SampleInfo[] = [];
const listeners = new Set<() => void>();

function publish(next: readonly SampleInfo[]) {
  list = [...next].sort((a, b) => a.createdAt - b.createdAt);
  for (const l of [...listeners]) l();
}

const infoOf = ({ audio: _audio, ...info }: StoredSample): SampleInfo => info;

export async function loadSamples() {
  if (loaded) return;
  loaded = true;
  try {
    publish((await sampleDb.all()).map(infoOf));
  } catch (e) {
    loaded = false;
    console.error("Could not read the saved samples", e);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadSamples();
  return () => {
    listeners.delete(listener);
  };
}

export const useSamples = () =>
  useSyncExternalStore(
    subscribe,
    () => list,
    () => NONE,
  );
export const sampleInfo = (id: string) => list.find((s) => s.id === id);
export const sampleAudio = async (id: string) => (await sampleDb.get(id))?.audio;

export type UploadResult = { sample: SampleInfo; trimmed: boolean };

/** Decodes an uploaded file (rejects if it isn't audio), trims it and saves it on the device. */
export async function addSample(file: File): Promise<UploadResult> {
  const sampleRate = 48000;
  const decoder = new OfflineAudioContext(1, 1, sampleRate);
  const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
  const trimmed = buffer.duration > MAX_SAMPLE_SECONDS;
  const length = Math.min(buffer.length, MAX_SAMPLE_SECONDS * buffer.sampleRate);
  const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) =>
    buffer.getChannelData(c).subarray(0, length),
  );
  const hz = detectPitch(channels[0], buffer.sampleRate);
  const sample: StoredSample = {
    // randomUUID needs a secure context, which a dev server on a LAN address isn't.
    id:
      crypto.randomUUID?.() ??
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    name: file.name.replace(/\.[^.]+$/, "") || "sample",
    audio: trimmed
      ? encodeWav([interleave16(channels)], buffer.sampleRate, channels.length)
      : new Blob([await file.arrayBuffer()], { type: file.type }),
    duration: length / buffer.sampleRate,
    rootNote: hz ? Math.round(hzToMidi(hz)) : 60,
    createdAt: Date.now(),
  };
  await sampleDb.put(sample);
  // Asks the browser not to throw the sounds out when space runs low (best effort).
  void navigator.storage?.persist?.().catch(() => false);
  publish([...list, infoOf(sample)]);
  return { sample: infoOf(sample), trimmed };
}

export async function updateSample(
  id: string,
  patch: Partial<Pick<StoredSample, "name" | "rootNote">>,
) {
  publish(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const stored = await sampleDb.get(id);
  if (stored) await sampleDb.put({ ...stored, ...patch });
}

export async function deleteSample(id: string) {
  await sampleDb.delete(id);
  publish(list.filter((s) => s.id !== id));
}
