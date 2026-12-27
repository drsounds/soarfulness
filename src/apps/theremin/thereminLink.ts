import { useSyncExternalStore } from "react";
import type { CameraProblem } from "./CameraFeed";
import { sourceOf, touchOnly, type ThereminSettings } from "./settings";
import type { RoamingLink } from "./types";

// What the render loop's ThereminRuntime and the React side (ThereminOverlay, ThereminPanel) tell
// each other.

export type ThereminStatus = {
  roaming: RoamingLink;
  camera: "off" | "starting" | "on" | CameraProblem;
  /** The hand model, and the one that finds the person in the picture. */
  hands: "idle" | "loading" | "ready" | "failed";
  background: "idle" | "loading" | "ready" | "failed";
};

let status: ThereminStatus = {
  roaming: "off",
  camera: "off",
  hands: "idle",
  background: "idle",
};
const listeners = new Set<() => void>();

export const thereminLink = {
  /** Fingers (or the mouse) on the playing surface: 0..1 from its top left corner, by pointer id. */
  pointers: new Map<number, { x: number; y: number }>(),
  status: () => status,
  setStatus(patch: Partial<ThereminStatus>) {
    const next = { ...status, ...patch };
    if (
      next.roaming === status.roaming &&
      next.camera === status.camera &&
      next.hands === status.hands &&
      next.background === status.background
    )
      return;
    status = next;
    for (const l of [...listeners]) l();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useThereminStatus(): ThereminStatus {
  return useSyncExternalStore(thereminLink.subscribe, thereminLink.status, thereminLink.status);
}

/** What to tell the player right now, as a key under dial.theremin.status. */
export function thereminStatusKey(
  status: ThereminStatus,
  s: Pick<
    ThereminSettings,
    "thereminSource" | "thereminCamera" | "thereminBgRemoval" | "thereminVideoOpacity"
  >,
  audioOn: boolean,
  /** False while something else than the hands plays. */
  withHands = true,
): string {
  if (sourceOf(s) === "roaming") {
    if (status.roaming === "off") return "roaming.connecting";
    // A whole body also plays without a picture, from steps and movements.
    const plays = status.roaming === "tracking" || (status.roaming === "waiting" && !withHands);
    if (!plays) return `roaming.${status.roaming}`;
  } else if (!touchOnly(s)) {
    if (status.camera === "off") return "starting";
    if (status.camera !== "on") return status.camera;
    if (withHands && status.hands === "failed") return "handsFailed";
    if (withHands && status.hands !== "ready") return "loadingHands";
    if (s.thereminBgRemoval && s.thereminVideoOpacity > 0) {
      if (status.background === "failed") return "backgroundFailed";
      if (status.background !== "ready") return "loadingBackground";
    }
  }
  if (!audioOn) return "muted";
  return touchOnly(s) ? "playTouch" : "play";
}
