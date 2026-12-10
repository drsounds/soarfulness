// Runs background work (autosave, audit snapshots) in an idle gap between
// frames instead of in the middle of one, so it doesn't cause a hitch in
// the render loop. Falls back to a short timeout where requestIdleCallback
// is missing (Safari).
//
// schedule() while a task is already waiting swaps in the new task but keeps
// the timer running, so calling it on every change coalesces a burst into
// one run at most `delayMs` (+ idle wait) after the first change. That is a
// throttle, not a debounce: values that change every 100 ms still get saved.
// `timeoutMs` bounds how long the idle wait may take.
export type IdleRunner = {
  schedule(task: () => void, delayMs?: number): void;
  // Runs a waiting task right now (e.g. on pagehide). No-op if none.
  flush(): void;
  cancel(): void;
};

export function onIdle(timeoutMs = 2000): IdleRunner {
  let pending: (() => void) | null = null;
  let delayId: ReturnType<typeof setTimeout> | null = null;
  let idleId: number | null = null;
  const hasIdle = typeof requestIdleCallback === "function";

  const clear = () => {
    if (delayId !== null) clearTimeout(delayId);
    if (idleId !== null) {
      if (hasIdle) cancelIdleCallback(idleId);
      else clearTimeout(idleId);
    }
    delayId = null;
    idleId = null;
  };
  const run = () => {
    clear();
    const task = pending;
    pending = null;
    task?.();
  };
  const waitForIdle = () => {
    delayId = null;
    idleId = hasIdle
      ? requestIdleCallback(run, { timeout: timeoutMs })
      : (setTimeout(run, 50) as unknown as number);
  };

  return {
    schedule(task, delayMs = 0) {
      const waiting = pending !== null;
      pending = task;
      if (waiting) return;
      if (delayMs > 0) delayId = setTimeout(waitForIdle, delayMs);
      else waitForIdle();
    },
    flush: run,
    cancel() {
      clear();
      pending = null;
    },
  };
}
