import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pencil, X } from "lucide-react";
import { moveShortcut, removeShortcut, updateShortcut, type Shortcut } from "./config";
import { shortcutsStore, useShortcutsState } from "./store";
import {
  formatShortcutValue,
  nextOption,
  numberRange,
  snapToStep,
  type ShortcutTarget,
} from "./targets";
import { inactiveReason, type VisibilityContext } from "./visibility";

// GENVÄGAR: the shortcuts on the main view. Each one is a live control for
// one setting: an on/off chip, a value chip that opens a slider (or a slider
// shown all the time), or a chip that steps through a list. Outside edit mode
// only the shortcuts whose mode/feature is on are drawn; in edit mode all of
// them are, with move / edit / remove buttons.

export type ShortcutTrayProps = {
  values: Readonly<Record<string, unknown>>;
  apply: (patch: Record<string, unknown>) => void;
  visibility: VisibilityContext;
  /** "swing" → "GUNGA". */
  modeLabel: (mode: string) => string;
  /** Hide the tray (e.g. while the settings panel is open). */
  hidden?: boolean;
};

const POSITION_CLASS = {
  // Phones: start at the left edge and stay clear of the button column on
  // the right; wider screens: centered under the top bar.
  top: "left-[calc(env(safe-area-inset-left,0px)+1rem)] top-[calc(env(safe-area-inset-top,0px)+4.75rem)] max-w-[calc(100%-6.5rem)] flex-row flex-wrap justify-start sm:left-1/2 sm:w-max sm:max-w-[calc(100%-11rem)] sm:-translate-x-1/2 sm:justify-center",
  left: "left-[calc(env(safe-area-inset-left,0px)+1rem)] top-[calc(env(safe-area-inset-top,0px)+5.5rem)] max-h-[calc(100dvh-24rem)] flex-col flex-wrap items-start",
  bottom:
    "bottom-[calc(env(safe-area-inset-bottom,0px)+13.5rem)] left-[calc(env(safe-area-inset-left,0px)+1rem)] max-w-[calc(100%-6.5rem)] flex-row flex-wrap-reverse justify-start sm:left-1/2 sm:w-max sm:max-w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:justify-center",
} as const;

export function ShortcutTray({ values, apply, visibility, modeLabel, hidden }: ShortcutTrayProps) {
  const { t } = useTranslation();
  const { config, editing } = useShortcutsState();
  const [sheetId, setSheetId] = useState<string | null>(null);
  const resolver = shortcutsStore.resolver;
  if (hidden && !editing) return null;

  const vertical = config.trayPosition === "left";
  const rows = config.shortcuts
    .map((s) => ({ s, target: resolver?.target(s.key) }))
    .filter((r): r is { s: Shortcut; target: ShortcutTarget } => !!r.target);
  const reasonText = (key: string): string | null => {
    const r = inactiveReason(key, visibility);
    if (!r) return null;
    if ("mode" in r) return t("shortcuts.hiddenMode", { what: modeLabel(r.mode) });
    if ("app" in r) return t("shortcuts.hiddenApp");
    return t("shortcuts.hiddenWhen", { what: resolver?.target(r.switch)?.label ?? r.switch });
  };
  const shown = rows.filter(({ s }) => editing || s.always || !reasonText(s.key));
  const sheet = sheetId ? config.shortcuts.find((s) => s.id === sheetId) : undefined;

  if (!shown.length && !editing) return null;

  return (
    <>
      <div
        className={`pointer-events-none absolute z-20 flex gap-1.5 ${POSITION_CLASS[config.trayPosition]}`}
        data-shortcut-tray=""
      >
        {editing && !shown.length && (
          <div className="ui-surface ui-ink-muted pointer-events-auto rounded-2xl border border-dashed px-4 py-3 text-[10px] tracking-[0.2em] backdrop-blur-md">
            {t("shortcuts.edit.hint")}
          </div>
        )}
        {shown.map(({ s, target }, i) => {
          const reason = s.always ? null : reasonText(s.key);
          return (
            <div
              key={s.id}
              className={`pointer-events-auto relative flex flex-col items-center gap-1 ${
                editing ? "ui-line-2 rounded-2xl border border-dashed p-1" : ""
              } ${editing && reason ? "opacity-60" : ""}`}
            >
              <div className={editing ? "pointer-events-none" : undefined}>
                <ShortcutControl
                  shortcut={s}
                  target={target}
                  value={values[s.key]}
                  onChange={(v) => apply({ [s.key]: v })}
                />
              </div>
              {editing && (
                <>
                  {reason && (
                    <span className="ui-ink-muted max-w-[10rem] text-center text-[8px] tracking-[0.12em]">
                      {reason}
                    </span>
                  )}
                  <div className="flex items-center gap-1">
                    <EditIcon
                      label={t("shortcuts.item.moveEarlier")}
                      disabled={i === 0}
                      onClick={() => shortcutsStore.setConfig((c) => moveShortcut(c, s.id, -1))}
                    >
                      {vertical ? <ChevronUp size={14} /> : <ChevronLeft size={14} />}
                    </EditIcon>
                    <EditIcon
                      label={t("shortcuts.item.moveLater")}
                      disabled={i === shown.length - 1}
                      onClick={() => shortcutsStore.setConfig((c) => moveShortcut(c, s.id, 1))}
                    >
                      {vertical ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </EditIcon>
                    <EditIcon label={t("shortcuts.item.edit")} onClick={() => setSheetId(s.id)}>
                      <Pencil size={13} />
                    </EditIcon>
                    <EditIcon
                      label={t("shortcuts.item.remove")}
                      onClick={() => shortcutsStore.setConfig((c) => removeShortcut(c, s.id))}
                    >
                      <X size={14} />
                    </EditIcon>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      {sheet && (
        <ShortcutSheet
          shortcut={sheet}
          target={resolver?.target(sheet.key)}
          onClose={() => setSheetId(null)}
        />
      )}
    </>
  );
}

export function EditIcon({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="ui-surface-strong ui-line-2 ui-ink ui-press pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------ control ----

function ShortcutControl({
  shortcut,
  target,
  value,
  onChange,
}: {
  shortcut: Shortcut;
  target: ShortcutTarget;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = shortcut.label ?? target.label;
  const readout = formatShortcutValue(target, value, {
    on: t("shortcuts.on"),
    off: t("shortcuts.off"),
  });
  const chipClass = (lit: boolean) =>
    `flex h-9 items-center gap-2 rounded-full border px-3 backdrop-blur-md transition active:scale-95 ${
      lit ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink ui-press"
    }`;
  const caption = (
    <span className="max-w-[9rem] truncate text-[9px] font-light tracking-[0.22em]">{label}</span>
  );
  const valueText = (
    <span className="text-[10px] font-medium tabular-nums tracking-wider">{readout}</span>
  );

  if (target.kind === "bool") {
    return (
      <button
        type="button"
        aria-pressed={value === true}
        onClick={() => onChange(!value)}
        className={chipClass(value === true)}
      >
        {caption}
        {valueText}
      </button>
    );
  }

  if (target.kind === "enum") {
    const options = target.options ?? [];
    if (shortcut.style === "slider" && options.length) {
      return (
        <label className={chipClass(false)}>
          {caption}
          <select
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            className="ui-ink bg-transparent text-[10px] font-medium tracking-wider outline-none"
          >
            {options.map((o) => (
              <option key={o} value={o} className="text-black">
                {o.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      );
    }
    return (
      <button
        type="button"
        onClick={() => {
          const next = nextOption(target, value);
          if (next !== undefined) onChange(next);
        }}
        className={chipClass(false)}
      >
        {caption}
        {valueText}
      </button>
    );
  }

  const n = typeof value === "number" ? value : Number(value) || 0;
  const { min, max } = numberRange(target, n);
  const slider = (
    <input
      type="range"
      min={min}
      max={max}
      step={target.step > 0 ? target.step : (max - min) / 100}
      value={Math.max(min, Math.min(max, n))}
      onChange={(e) => onChange(snapToStep(target, Number(e.target.value)))}
      aria-label={label}
      aria-valuetext={readout}
      className="h-4 w-24 cursor-pointer accent-[var(--ui-accent)] sm:w-32"
    />
  );
  if (shortcut.style === "slider") {
    return (
      <div className="ui-surface ui-ink flex h-9 items-center gap-2 rounded-full border px-3 backdrop-blur-md">
        {caption}
        {slider}
        <span className="w-10 text-right">{valueText}</span>
      </div>
    );
  }
  return (
    <div className="relative flex flex-col items-center">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={chipClass(open)}
      >
        {caption}
        {valueText}
      </button>
      {open && (
        <div className="ui-surface-strong ui-ink absolute top-full z-30 mt-1 flex items-center gap-2 rounded-full border px-3 py-1.5 shadow-xl backdrop-blur-xl">
          {slider}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------- sheet ----

function ShortcutSheet({
  shortcut,
  target,
  onClose,
}: {
  shortcut: Shortcut;
  target: ShortcutTarget | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = (patch: Partial<Omit<Shortcut, "id" | "key">>) =>
    shortcutsStore.setConfig((c) => updateShortcut(c, shortcut.id, patch));
  const segment = (on: boolean) =>
    `flex-1 rounded-full border px-3 py-2 text-xs font-medium tracking-[0.15em] transition ${
      on ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-ink-muted ui-press"
    }`;
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("shortcuts.sheet.title")}
        onClick={(e) => e.stopPropagation()}
        className="ui-surface-solid flex w-full max-w-sm flex-col gap-4 rounded-t-3xl border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:pb-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="ui-ink text-base font-semibold leading-snug">
            {target?.label ?? shortcut.key}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="ui-tint-1 ui-ink ui-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-base transition active:scale-95"
          >
            ✕
          </button>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="ui-ink-muted text-[10px] tracking-[0.25em]">
            {t("shortcuts.sheet.name")}
          </span>
          <input
            type="text"
            value={shortcut.label ?? ""}
            placeholder={target?.label ?? shortcut.key}
            maxLength={40}
            onChange={(e) => update({ label: e.target.value })}
            className="ui-ink ui-line-2 rounded-xl border bg-transparent px-3 py-2 text-sm outline-none"
          />
        </label>
        {target && target.kind !== "bool" && (
          <div className="flex flex-col gap-1.5">
            <span className="ui-ink-muted text-[10px] tracking-[0.25em]">
              {t("shortcuts.sheet.style")}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={segment(shortcut.style === "chip")}
                onClick={() => update({ style: "chip" })}
              >
                {t("shortcuts.sheet.styleChip")}
              </button>
              <button
                type="button"
                className={segment(shortcut.style === "slider")}
                onClick={() => update({ style: "slider" })}
              >
                {target.kind === "enum"
                  ? t("shortcuts.sheet.styleList")
                  : t("shortcuts.sheet.styleSlider")}
              </button>
            </div>
          </div>
        )}
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={!!shortcut.always}
            onChange={(e) => update({ always: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-[var(--ui-accent)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="ui-ink text-sm">{t("shortcuts.sheet.always")}</span>
            <span className="ui-ink-muted text-xs">{t("shortcuts.sheet.alwaysDesc")}</span>
          </span>
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              shortcutsStore.setConfig((c) => removeShortcut(c, shortcut.id));
              onClose();
            }}
            className="ui-line-2 ui-press flex-1 rounded-full border px-4 py-3 text-sm font-medium text-red-400 transition active:scale-[0.99]"
          >
            {t("shortcuts.sheet.remove")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ui-tint-1 ui-ink ui-press flex-1 rounded-full border px-4 py-3 text-sm font-medium transition active:scale-[0.99]"
          >
            {t("shortcuts.sheet.done")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
