import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Move, RotateCcw } from "lucide-react";
import { placeElement, resetElementPosition, setElementHidden } from "./config";
import { shortcutsStore, useShortcutsState } from "./store";
import { useLongPress } from "./useLongPress";

// GENVÄGAR: any main view element can be moved freely and hidden. Wrap it in
// <Movable id> (or spread useMovable(id) on an element that is already
// positioned). Outside edit mode a hidden element is gone and a moved one is
// offset from where the app puts it; a long press offers "hide" and edit
// mode. In edit mode the element gets a dashed frame you drag, plus hide /
// show and back-to-its-place buttons.

export type MovableOptions = {
  /** Shown on the frame and as the long-press menu's title. */
  label?: string;
  /** False for elements that must stay (the pencil itself). */
  hideable?: boolean;
  /** More edit buttons (e.g. a control's settings and remove). */
  actions?: ReactNode;
  /**
   * Inside another Movable (one dial of the lever console): its frame sits
   * above the outer one's, so the dial drags on its own while the gaps
   * between dials still drag the whole block.
   */
  nested?: boolean;
  /** Holds nested Movables: its own buttons go above the frame, clear of theirs. */
  group?: boolean;
};

type Drag = { id: number; sx: number; sy: number; ox: number; oy: number; dx: number; dy: number };

export function useMovable(id: string, opts: MovableOptions = {}) {
  const { t } = useTranslation();
  const { config, editing } = useShortcutsState();
  const el = config.elements[id];
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const hideable = opts.hideable !== false;
  const hidden = !!el?.hidden && hideable;

  const vw = typeof window === "undefined" ? 1 : window.innerWidth;
  const vh = typeof window === "undefined" ? 1 : window.innerHeight;
  const x = (el?.x ?? 0) * vw + (drag?.dx ?? 0);
  const y = (el?.y ?? 0) * vh + (drag?.dy ?? 0);

  const press = useLongPress(
    editing
      ? null
      : ({ x: px, y: py }) =>
          shortcutsStore.openMenu({
            x: px,
            y: py,
            title: opts.label ?? "",
            items: [
              ...(hideable
                ? [
                    {
                      label: t("shortcuts.menu.hide"),
                      danger: true,
                      onSelect: () => {
                        shortcutsStore.setConfig((c) => setElementHidden(c, id, true));
                        shortcutsStore.showToast(t("shortcuts.toast.hidden"));
                      },
                    },
                  ]
                : []),
              { label: t("shortcuts.menu.edit"), onSelect: () => shortcutsStore.setEditing(true) },
            ],
          }),
  );

  const style: CSSProperties = {};
  if (x || y) style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  // A hidden dial in the lever console keeps its slot, so hiding one doesn't
  // shift the others away from where they were placed.
  if (hidden && !editing) {
    if (opts.nested) style.visibility = "hidden";
    else style.display = "none";
  }
  if (drag) style.zIndex = 70;

  const overlay = editing ? (
    <div
      data-movable-frame=""
      className={`pointer-events-auto absolute -inset-1 ${opts.nested ? "z-[30]" : "z-[25]"} cursor-move touch-none rounded-xl border border-dashed ${
        drag ? "border-[var(--ui-accent)] bg-white/10" : "ui-line-3 bg-black/10"
      }`}
      role="button"
      tabIndex={0}
      aria-label={t("shortcuts.item.drag", { what: opts.label ?? id })}
      title={opts.label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const d = {
          id: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          ox: el?.x ?? 0,
          oy: el?.y ?? 0,
          dx: 0,
          dy: 0,
        };
        dragRef.current = d;
        setDrag(d);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d || d.id !== e.pointerId) return;
        const next = { ...d, dx: e.clientX - d.sx, dy: e.clientY - d.sy };
        dragRef.current = next;
        setDrag(next);
      }}
      onPointerUp={(e) => {
        const d = dragRef.current;
        dragRef.current = null;
        setDrag(null);
        if (!d || d.id !== e.pointerId || (!d.dx && !d.dy)) return;
        shortcutsStore.setConfig((c) =>
          placeElement(c, id, d.ox + d.dx / window.innerWidth, d.oy + d.dy / window.innerHeight),
        );
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        setDrag(null);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 8;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (!dx && !dy) return;
        e.preventDefault();
        shortcutsStore.setConfig((c) =>
          placeElement(
            c,
            id,
            (c.elements[id]?.x ?? 0) + dx / window.innerWidth,
            (c.elements[id]?.y ?? 0) + dy / window.innerHeight,
          ),
        );
      }}
    >
      <div
        className={`absolute right-0 flex gap-0.5 ${opts.group ? "-top-8" : "-top-3"}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {opts.actions}
        {(el?.x || el?.y) && (
          <FrameButton
            label={t("shortcuts.item.resetPosition")}
            onClick={() => shortcutsStore.setConfig((c) => resetElementPosition(c, id))}
          >
            <RotateCcw size={11} />
          </FrameButton>
        )}
        {hideable && (
          <FrameButton
            label={hidden ? t("shortcuts.item.show") : t("shortcuts.item.hide")}
            onClick={() => shortcutsStore.setConfig((c) => setElementHidden(c, id, !hidden))}
          >
            {hidden ? <EyeOff size={11} /> : <Eye size={11} />}
          </FrameButton>
        )}
      </div>
      {drag && (
        <Move
          size={14}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white"
        />
      )}
    </div>
  ) : null;

  return {
    style,
    overlay,
    editing,
    hidden,
    /** Spread on the element for the long-press menu (outside edit mode). */
    press,
    /** Extra classes for the element: faded while hidden in edit mode. */
    className: editing && hidden ? "opacity-40" : "",
  };
}

export function FrameButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="ui-surface-solid ui-line-2 ui-ink pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full border shadow transition active:scale-90"
    >
      {children}
    </button>
  );
}

/**
 * A movable, hideable wrapper for a main view element. In normal flow (a top
 * bar button, a HUD column button, a settings control) it is a relative box;
 * give it the element's own absolute className and style to make an already
 * positioned block movable.
 */
export function Movable({
  id,
  label,
  hideable,
  actions,
  nested,
  group,
  className = "",
  style,
  children,
}: MovableOptions & {
  id: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const m = useMovable(id, { label, hideable, actions, nested, group });
  const positioned = /(^|\s)(absolute|fixed)(\s|$)/.test(className);
  return (
    <div
      data-movable={id}
      {...m.press}
      className={`${positioned ? "" : "relative"} ${className} ${m.className}`}
      style={{ WebkitTouchCallout: "none", ...style, ...m.style }}
    >
      {children}
      {m.overlay}
    </div>
  );
}
