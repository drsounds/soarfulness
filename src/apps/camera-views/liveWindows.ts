import type { CamViewWindow } from "./settings";

// While a finger drags a window (moving, resizing or turning its view), the
// new values go here every move and the runtime draws with them at once;
// the settings get the end result when the finger lifts. Saving on every
// move would re-render the whole page for each pointer event.
const live = new Map<number, Partial<CamViewWindow>>();

export function setLiveWindow(id: number, patch: Partial<CamViewWindow> | null) {
  if (patch) live.set(id, patch);
  else live.delete(id);
}

/** The window with any drag in progress applied. */
export function withLive(w: CamViewWindow): CamViewWindow {
  const p = live.get(w.id);
  return p ? { ...w, ...p } : w;
}
