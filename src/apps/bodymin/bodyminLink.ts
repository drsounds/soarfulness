import { useSyncExternalStore } from "react";
import type { BodyActivity } from "./BodyReader";

// What BodyminRuntime tells the interface: null while the body doesn't play.

/** "legs": the legs are out of the picture, so steps and sitting can't be told. */
export type BodyminStatus = "loading" | "failed" | "nobody" | "legs" | BodyActivity;

let status: BodyminStatus | null = null;
const listeners = new Set<() => void>();

export const bodyminLink = {
  setStatus(next: BodyminStatus | null) {
    if (next === status) return;
    status = next;
    for (const l of [...listeners]) l();
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useBodyminStatus = () =>
  useSyncExternalStore(
    subscribe,
    () => status,
    () => null,
  );
