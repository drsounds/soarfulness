import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ArrowUpDown, Check, Download, Pencil, Plus, RotateCcw, Upload } from "lucide-react";
import { exportShortcuts, importShortcuts } from "./io";
import { shortcutsStore, useShortcutsState } from "./store";

// GENVÄGAR: the parts of the feature that float over everything: the
// long-press menu, the short confirmation toast, and the edit mode bar
// (tray position, button side, add, export, import, reset, done).

export function ShortcutsHost({ onAddShortcut }: { onAddShortcut: () => void }) {
  const { menu, toast, editing } = useShortcutsState();
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      {menu && <ShortcutMenu />}
      {editing && <EditBar onAddShortcut={onAddShortcut} />}
      {toast && (
        <div
          role="status"
          className="ui-surface-strong ui-ink pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top,0px)+1.25rem)] z-[80] -translate-x-1/2 rounded-full border px-4 py-2 text-xs tracking-[0.12em] shadow-xl backdrop-blur-xl"
        >
          {toast}
        </div>
      )}
    </>,
    document.body,
  );
}

/** The pencil in the main view's top corner: toggles edit mode. */
export function ShortcutsPencilButton() {
  const { t } = useTranslation();
  const { editing } = useShortcutsState();
  return (
    <button
      type="button"
      onClick={() => shortcutsStore.setEditing(!editing)}
      aria-pressed={editing}
      aria-label={editing ? t("shortcuts.doneAria") : t("shortcuts.pencilAria")}
      title={editing ? t("shortcuts.doneAria") : t("shortcuts.pencilAria")}
      className={`pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
        editing ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink ui-press"
      }`}
    >
      {editing ? <Check size={19} strokeWidth={1.8} /> : <Pencil size={17} strokeWidth={1.6} />}
    </button>
  );
}

function ShortcutMenu() {
  const { menu } = useShortcutsState();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(window.innerWidth - r.width - pad, menu.x - r.width / 2));
    const below = menu.y + 12;
    const top =
      below + r.height + pad > window.innerHeight ? Math.max(pad, menu.y - r.height - 12) : below;
    setPos({ left, top });
  }, [menu]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") shortcutsStore.closeMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!menu) return null;
  return (
    <div
      className="fixed inset-0 z-[75]"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) shortcutsStore.closeMenu();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={ref}
        role="menu"
        aria-label={menu.title}
        style={pos ?? { left: -9999, top: -9999 }}
        className="ui-surface-solid absolute flex min-w-[14rem] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl"
      >
        <div className="ui-ink-muted ui-line-1 border-b px-4 py-2 text-[10px] tracking-[0.22em]">
          {menu.title}
        </div>
        {menu.items.map((item, i) => (
          <button
            key={i}
            type="button"
            role="menuitem"
            autoFocus={i === 0}
            onClick={() => {
              shortcutsStore.closeMenu();
              item.onSelect();
            }}
            className={`ui-press ui-focus-surface px-4 py-3 text-left text-sm outline-none ${
              item.danger ? "text-red-400" : "ui-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function EditBar({ onAddShortcut }: { onAddShortcut: () => void }) {
  const { t } = useTranslation();
  // The bar can sit at the bottom or the top, so it never covers what you
  // want to move.
  const [atTop, setAtTop] = useState(false);
  const icon =
    "ui-line-2 ui-ink ui-press flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[9px] font-medium tracking-[0.18em] transition active:scale-95";
  return (
    <div
      role="toolbar"
      aria-label={t("shortcuts.edit.title")}
      className={`ui-surface-solid fixed ${
        atTop
          ? "top-[calc(env(safe-area-inset-top,0px)+4.5rem)]"
          : "bottom-[calc(env(safe-area-inset-bottom,0px)+1rem)]"
      } left-1/2 z-[60] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col gap-2 select-none rounded-3xl border px-4 py-3 shadow-2xl backdrop-blur-xl`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="ui-ink text-[10px] font-semibold tracking-[0.28em]">
          {t("shortcuts.edit.title")}
        </span>
        <button
          type="button"
          onClick={() => setAtTop((v) => !v)}
          aria-label={t("shortcuts.edit.moveBar")}
          title={t("shortcuts.edit.moveBar")}
          className="ui-line-2 ui-ink ui-press ml-auto flex h-7 w-7 items-center justify-center rounded-full border transition active:scale-95"
        >
          <ArrowUpDown size={12} />
        </button>
        <button
          type="button"
          onClick={() => shortcutsStore.setEditing(false)}
          className="ui-line-3 ui-tint-2 ui-ink flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[9px] font-semibold tracking-[0.2em] transition active:scale-95"
        >
          <Check size={12} /> {t("shortcuts.edit.done")}
        </button>
      </div>
      <p className="ui-ink-muted max-w-[22rem] text-[10px] leading-snug">
        {t("shortcuts.edit.howTo")}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={icon}
          onClick={() => {
            shortcutsStore.setEditing(false);
            onAddShortcut();
          }}
        >
          <Plus size={12} /> {t("shortcuts.edit.add")}
        </button>
        <button
          type="button"
          className={icon}
          onClick={() => void exportShortcuts({ done: t("shortcuts.toast.exported") })}
        >
          <Download size={12} /> {t("shortcuts.edit.export")}
        </button>
        <button
          type="button"
          className={icon}
          onClick={() =>
            importShortcuts({
              done: t("shortcuts.toast.imported"),
              failed: t("shortcuts.toast.importFailed"),
            })
          }
        >
          <Upload size={12} /> {t("shortcuts.edit.import")}
        </button>
        <button
          type="button"
          className={icon}
          onClick={() => shortcutsStore.setConfig((c) => ({ ...c, elements: {} }))}
          title={t("shortcuts.edit.resetTitle")}
        >
          <RotateCcw size={12} /> {t("shortcuts.edit.reset")}
        </button>
      </div>
    </div>
  );
}
