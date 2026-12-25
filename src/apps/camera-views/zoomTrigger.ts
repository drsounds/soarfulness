// "ZOOM OUT AGAIN" / "PLACE AGAIN": a press count per view ("main", or a window's id), read
// by the view rigs each frame. Kept out of the settings on purpose: a press
// is an event, not something to save or share.
const presses = new Map<string, number>();

export function zoomOutAgain(view: string) {
  presses.set(view, (presses.get(view) ?? 0) + 1);
}

export function zoomPresses(view: string): number {
  return presses.get(view) ?? 0;
}
