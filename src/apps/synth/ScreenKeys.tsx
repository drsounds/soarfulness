import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { noteName } from "@/apps/theremin/music";
import { synthKeys as keys } from "./synthKeys";

const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** How many white keys lie to the left of each black one. */
const BLACK = [
  [1, 1],
  [3, 2],
  [6, 4],
  [8, 5],
  [10, 6],
];
const OCTAVES = 2;

/**
 * A two-octave piano over the lower buttons, above the time bar. Slide between keys, or play
 * chords.
 */
export function ScreenKeys({ base }: { base: number }) {
  const { t } = useTranslation();
  const [held, setHeld] = useState<ReadonlySet<number>>(() => new Set(keys.heldNotes()));
  /** The note under each finger. */
  const fingers = useRef(new Map<number, number>());

  useEffect(() => keys.subscribe(() => setHeld(new Set(keys.heldNotes()))), []);
  useEffect(() => () => keys.releaseAll("screen"), []);

  const move = (id: number, note: number | null) => {
    const before = fingers.current.get(id) ?? null;
    if (before === note) return;
    if (note === null) fingers.current.delete(id);
    else fingers.current.set(id, note);
    if (before !== null && ![...fingers.current.values()].includes(before))
      keys.off(before, "screen");
    if (note !== null) keys.on(note, 0.8, "screen");
  };
  const noteAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-note]");
    return el ? Number(el.dataset.note) : null;
  };

  const whites = OCTAVES * 7 + 1;
  const key = (note: number, black: boolean, left: number) => (
    <div
      key={note}
      data-note={note}
      className={`absolute top-0 flex items-end justify-center rounded-b-md border transition-colors duration-75 ${
        black
          ? `z-10 h-[60%] border-black ${held.has(note) ? "bg-[#9b7bff]" : "bg-[#17111f]"}`
          : `h-full border-black/40 ${held.has(note) ? "bg-[#ffb385]" : "bg-[#f4efe9]"}`
      }`}
      style={{ left: `${left}%`, width: `${((black ? 0.62 : 1) * 100) / whites}%` }}
    >
      {!black && note % 12 === 0 && (
        <span className="pointer-events-none pb-1 text-[10px] text-black/50">{noteName(note)}</span>
      )}
    </div>
  );

  const all = [];
  for (let o = 0; o < OCTAVES; o++) {
    const c = base + o * 12;
    WHITE.forEach((step, i) => all.push(key(c + step, false, ((o * 7 + i) * 100) / whites)));
    for (const [step, after] of BLACK)
      all.push(key(c + step, true, ((o * 7 + after - 0.31) * 100) / whites));
  }
  all.push(key(base + OCTAVES * 12, false, ((whites - 1) * 100) / whites));

  return (
    <div
      role="group"
      aria-label={t("dial.synth.keysAria")}
      className="absolute inset-x-2 bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] z-20 mx-auto h-24 max-w-3xl touch-none select-none opacity-90"
      onPointerDown={(e) => {
        // Playing must not turn the view or keep the buttons awake.
        e.stopPropagation();
        // Without this the first key would keep the finger, and sliding wouldn't change note.
        (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
        move(e.pointerId, noteAt(e.clientX, e.clientY));
      }}
      onPointerMove={(e) => {
        if (!fingers.current.has(e.pointerId)) return;
        e.stopPropagation();
        move(e.pointerId, noteAt(e.clientX, e.clientY));
      }}
      onPointerUp={(e) => move(e.pointerId, null)}
      onPointerCancel={(e) => move(e.pointerId, null)}
      onPointerLeave={(e) => move(e.pointerId, null)}
    >
      {all}
    </div>
  );
}
