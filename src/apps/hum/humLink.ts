import { useSyncExternalStore } from "react";
import type { MicProblem } from "./HumMic";

// What HumRuntime tells the interface, and what the buttons ask of it.

export type HumStatus = {
  mic: "off" | "starting" | "on" | MicProblem;
  /** The hummed note, or "". */
  note: string;
  /** Taking down a phrase: listening, writing it down, or why there is no song from it. */
  phrase: "idle" | "recording" | "thinking" | "empty" | "failed";
  /** Seconds recorded, or percent written down. */
  progress: number;
  hasSong: boolean;
  playing: boolean;
};

export type HumRequest = "record" | "play" | "clear";

export const HUM_OFF: HumStatus = {
  mic: "off",
  note: "",
  phrase: "idle",
  progress: 0,
  hasSong: false,
  playing: false,
};

let status = HUM_OFF;
const listeners = new Set<() => void>();

export const humLink = {
  /** A press of a button; the runtime takes it on its next frame. */
  request: null as HumRequest | null,
  status: () => status,
  setStatus(patch: Partial<HumStatus>) {
    const keys = Object.keys(patch) as (keyof HumStatus)[];
    if (keys.every((k) => patch[k] === status[k])) return;
    status = { ...status, ...patch };
    for (const l of [...listeners]) l();
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useHumStatus = () => useSyncExternalStore(subscribe, humLink.status, () => HUM_OFF);
