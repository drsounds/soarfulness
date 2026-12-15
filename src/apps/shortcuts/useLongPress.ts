import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

// Long press for touch and mouse, plus right-click / the context-menu key on
// desktop, on any element. After a long press the click that the release
// would cause is swallowed, so the row's own tap action doesn't also run.

export const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

export type LongPressPoint = { x: number; y: number };

export type LongPressHandlers = {
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onContextMenu: (e: MouseEvent) => void;
  onClickCapture: (e: MouseEvent) => void;
};

// Nested long-press targets (one dial inside the movable lever console): the
// innermost one claims the press, so the outer one doesn't open its menu too.
const claimed = new WeakSet<Event>();
const claim = (e: { nativeEvent: Event }) => {
  if (claimed.has(e.nativeEvent)) return false;
  claimed.add(e.nativeEvent);
  return true;
};

export function useLongPress(
  onLongPress: ((p: LongPressPoint) => void) | null,
): LongPressHandlers | Record<string, never> {
  const cb = useRef(onLongPress);
  cb.current = onLongPress;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<LongPressPoint | null>(null);
  const fired = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!onLongPress) return {};

  const clear = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };
  const fire = (p: LongPressPoint) => {
    fired.current = true;
    clear();
    try {
      navigator.vibrate?.(12);
    } catch {
      // not allowed (no user gesture yet / iframe policy)
    }
    cb.current?.(p);
  };

  return {
    onPointerDown: (e) => {
      fired.current = false;
      if (e.button !== 0 || !claim(e)) return;
      clear();
      const p = { x: e.clientX, y: e.clientY };
      start.current = p;
      timer.current = setTimeout(() => fire(p), LONG_PRESS_MS);
    },
    onPointerMove: (e) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE_PX) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    // Right-click, the keyboard menu key, and Android's own long-press event:
    // the browser menu is replaced by ours (once per press).
    onContextMenu: (e) => {
      e.preventDefault();
      if (fired.current || !claim(e)) return;
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const keyboard = e.clientX === 0 && e.clientY === 0;
      fire(keyboard ? { x: r.left + r.width / 2, y: r.bottom } : { x: e.clientX, y: e.clientY });
    },
    onClickCapture: (e) => {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
