import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Pencil, X } from "lucide-react";
import { controlElementId, removeShortcut, updateShortcut, type Shortcut } from "./config";
import { FrameButton, Movable } from "./Movable";
import { rowId, useRowRegistry, type RowProps } from "./rows";
import { shortcutsStore, useShortcutsState } from "./store";
import { formatShortcutValue, numberRange, snapToStep, type ShortcutTarget } from "./targets";
import { inactiveReason, type VisibilityContext } from "./visibility";

// GENVÄGAR: the settings the user put on the main view, as the real
// controls: a slider with a typed value for numbers, a checkbox for on/off,
// a dropdown for lists and a − / + dial for everything else. They drive the
// settings row itself (rows.ts), so they work exactly like the settings
// dialog. Outside edit mode a control shows only while its mode/feature is
// on; every control can be dragged anywhere and hidden like any other main
// view element (Movable).

export type ShortcutTrayProps = {
  values: Readonly<Record<string, unknown>>;
  apply: (patch: Record<string, unknown>) => void;
  visibility: VisibilityContext;
  /** "swing" → "GUNGA". */
  modeLabel: (mode: string) => string;
  /** Hide the controls (e.g. while the settings panel is open). */
  hidden?: boolean;
  /** Distance of the controls' home row from the screen top, in rem. */
  topRem?: number;
};

/** A control's live state, whichever way it is driven. */
export type Control =
  | {
      kind: "number";
      value: number;
      text: string;
      min: number;
      max: number;
      step: number;
      set: (v: number) => void;
    }
  | { kind: "bool"; on: boolean; text: string; set: (on: boolean) => void }
  | { kind: "list"; index: number; options: string[]; set: (i: number) => void }
  | { kind: "stepper"; text: string; dec: () => void; inc: () => void };

export function controlFromRow(row: RowProps, onOff: { on: string; off: string }): Control {
  const { options, selectedIndex, onSelectIndex, rawValue, onSet, min, max } = row;
  if (options && selectedIndex !== undefined && onSelectIndex)
    return { kind: "list", index: selectedIndex, options, set: onSelectIndex };
  if (
    row.mode === "number" &&
    rawValue !== undefined &&
    onSet &&
    min !== undefined &&
    max !== undefined
  ) {
    const lo = Math.min(min, rawValue);
    const hi = Math.max(max, rawValue);
    return {
      kind: "number",
      value: rawValue,
      text: row.value,
      min: lo,
      max: hi,
      step: row.step ?? Math.max((hi - lo) / 100, 0.01),
      set: onSet,
    };
  }
  if (row.value === onOff.on || row.value === onOff.off) {
    const on = row.value === onOff.on;
    return { kind: "bool", on, text: row.value, set: (v) => (v ? row.onInc() : row.onDec()) };
  }
  return { kind: "stepper", text: row.value, dec: row.onDec, inc: row.onInc };
}

export function controlFromTarget(
  t: ShortcutTarget,
  value: unknown,
  set: (v: unknown) => void,
  onOff: { on: string; off: string },
): Control {
  const text = formatShortcutValue(t, value, onOff);
  if (t.kind === "bool") return { kind: "bool", on: value === true, text, set };
  if (t.kind === "enum") {
    const options = [...(t.options ?? [])];
    return {
      kind: "list",
      index: Math.max(0, options.indexOf(String(value))),
      options: options.map((o) => o.toUpperCase()),
      set: (i) => set(options[i]),
    };
  }
  const n = typeof value === "number" ? value : Number(value) || 0;
  const { min, max } = numberRange(t, n);
  return {
    kind: "number",
    value: n,
    text,
    min,
    max,
    step: t.step > 0 ? t.step : (max - min) / 100,
    set: (v) => set(snapToStep(t, v)),
  };
}

export function ShortcutTray({
  values,
  apply,
  visibility,
  modeLabel,
  hidden,
  topRem = 4.75,
}: ShortcutTrayProps) {
  const { t } = useTranslation();
  const { config, editing } = useShortcutsState();
  const [sheetId, setSheetId] = useState<string | null>(null);
  const resolver = shortcutsStore.resolver;
  const registry = useRowRegistry();
  if (hidden && !editing) return null;
  const onOff = { on: t("common.on"), off: t("common.off") };

  const reasonText = (key: string): string | null => {
    const r = inactiveReason(key, visibility);
    if (!r) return null;
    if ("mode" in r) return t("shortcuts.hiddenMode", { what: modeLabel(r.mode) });
    if ("app" in r) return t("shortcuts.hiddenApp");
    return t("shortcuts.hiddenWhen", { what: resolver?.target(r.switch)?.label ?? r.switch });
  };
  const items = config.shortcuts.map((s) => {
    const rowLabel = s.row ? (s.row.labelKey ? t(s.row.labelKey) : s.row.label) : undefined;
    const live = s.row && rowLabel ? registry.get(rowId(s.row.group, rowLabel)) : undefined;
    const target = s.key ? resolver?.target(s.key) : undefined;
    const keyReason = s.key && target ? reasonText(s.key) : null;
    // A row control needs its row on screen in settings (the settings UI
    // already hides the dials of features that are off); a key adds the
    // mode rules on top.
    const reason = keyReason ?? (s.row && !live ? t("shortcuts.hiddenRow") : null);
    const control: Control | null = live
      ? controlFromRow(live, onOff)
      : target && s.key
        ? controlFromTarget(target, values[s.key], (v) => apply({ [s.key as string]: v }), onOff)
        : null;
    const visible = editing || (!!control && (!reason || !!s.always));
    const title = s.label ?? live?.label ?? target?.label ?? rowLabel ?? s.key ?? "";
    return { s, control, reason: s.always && control ? null : reason, visible, title };
  });
  const shown = items.filter((it) => it.visible);
  const sheet = sheetId ? items.find((it) => it.s.id === sheetId) : undefined;

  if (!shown.length && !editing) return null;

  return (
    <>
      <div
        className="pointer-events-none absolute left-[calc(env(safe-area-inset-left,0px)+1rem)] z-20 flex max-w-[calc(100%-6.5rem)] flex-row flex-wrap items-start justify-start gap-2 sm:left-1/2 sm:w-max sm:max-w-[calc(100%-11rem)] sm:-translate-x-1/2 sm:justify-center"
        style={{ top: `calc(env(safe-area-inset-top, 0px) + ${topRem}rem)` }}
        data-shortcut-tray=""
      >
        {editing && !shown.length && (
          <div className="ui-surface ui-ink-muted pointer-events-auto rounded-2xl border border-dashed px-4 py-3 text-[10px] tracking-[0.2em] backdrop-blur-md">
            {t("shortcuts.edit.hint")}
          </div>
        )}
        {shown.map(({ s, control, reason, title }) => (
          <Movable
            key={s.id}
            id={controlElementId(s.id)}
            label={title}
            className="pointer-events-auto"
            actions={
              <>
                <FrameButton label={t("shortcuts.item.edit")} onClick={() => setSheetId(s.id)}>
                  <Pencil size={11} />
                </FrameButton>
                <FrameButton
                  label={t("shortcuts.item.remove")}
                  onClick={() => shortcutsStore.setConfig((c) => removeShortcut(c, s.id))}
                >
                  <X size={11} />
                </FrameButton>
              </>
            }
          >
            <div className={editing && reason ? "opacity-60" : undefined}>
              <ControlCard title={title} control={control} />
              {editing && reason && (
                <div className="ui-ink-muted mt-1 max-w-[12rem] text-center text-[8px] tracking-[0.12em]">
                  {reason}
                </div>
              )}
            </div>
          </Movable>
        ))}
      </div>
      {sheet && (
        <ShortcutSheet shortcut={sheet.s} title={sheet.title} onClose={() => setSheetId(null)} />
      )}
    </>
  );
}

// ------------------------------------------------------------ controls ----

function ControlCard({ title, control }: { title: string; control: Control | null }) {
  return (
    <div className="ui-surface ui-ink flex min-w-[9rem] flex-col gap-1 rounded-2xl border px-3 py-2 backdrop-blur-md">
      <span className="ui-ink-muted max-w-[14rem] truncate text-[9px] font-light tracking-[0.22em]">
        {title}
      </span>
      {control ? (
        <ControlBody control={control} title={title} />
      ) : (
        <span className="text-xs">–</span>
      )}
    </div>
  );
}

function ControlBody({ control: c, title }: { control: Control; title: string }) {
  switch (c.kind) {
    case "bool":
      return (
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-[11px] font-medium tracking-wider">{c.text}</span>
          <input
            type="checkbox"
            checked={c.on}
            onChange={(e) => c.set(e.target.checked)}
            aria-label={title}
            className="h-5 w-5 cursor-pointer accent-[var(--ui-accent)]"
          />
        </label>
      );
    case "list":
      return (
        <select
          value={c.index}
          onChange={(e) => c.set(Number(e.target.value))}
          aria-label={title}
          className="ui-ink ui-line-2 max-w-[14rem] cursor-pointer rounded-lg border bg-transparent px-2 py-1 text-[11px] font-medium tracking-wider outline-none"
        >
          {c.options.map((o, i) => (
            <option key={i} value={i} className="text-black">
              {o}
            </option>
          ))}
        </select>
      );
    case "number":
      return <NumberControl control={c} title={title} />;
    case "stepper": {
      const btn =
        "ui-line-2 ui-press flex h-7 w-7 items-center justify-center rounded-full border text-sm leading-none transition active:scale-90";
      return (
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label={`${title} −`} onClick={c.dec} className={btn}>
            −
          </button>
          <span className="max-w-[8rem] truncate text-center text-[11px] font-medium tabular-nums tracking-wider">
            {c.text}
          </span>
          <button type="button" aria-label={`${title} +`} onClick={c.inc} className={btn}>
            +
          </button>
        </div>
      );
    }
  }
}

function NumberControl({
  control: c,
  title,
}: {
  control: Extract<Control, { kind: "number" }>;
  title: string;
}) {
  // A typed value goes in as-is, past the slider's range too, like the
  // settings rows (typed values override the slider limits).
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [c.value]);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(",", "."));
    if (draft.trim() && Number.isFinite(v)) c.set(v);
    setDraft(null);
  };
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={c.min}
        max={c.max}
        step={c.step}
        value={Math.max(c.min, Math.min(c.max, c.value))}
        onChange={(e) => c.set(Number(e.target.value))}
        aria-label={title}
        aria-valuetext={c.text}
        className="h-4 w-28 cursor-pointer accent-[var(--ui-accent)] sm:w-36"
      />
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? String(+c.value.toFixed(4))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
        aria-label={`${title} (value)`}
        title={c.text}
        className="ui-ink ui-line-2 w-14 rounded-md border bg-transparent px-1 py-0.5 text-right text-[11px] tabular-nums outline-none"
      />
    </div>
  );
}

// -------------------------------------------------------------- sheet ----

function ShortcutSheet({
  shortcut,
  title,
  onClose,
}: {
  shortcut: Shortcut;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = (patch: Partial<Omit<Shortcut, "id" | "key" | "row">>) =>
    shortcutsStore.setConfig((c) => updateShortcut(c, shortcut.id, patch));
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
          <h2 className="ui-ink text-base font-semibold leading-snug">{title}</h2>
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
            placeholder={title}
            maxLength={40}
            onChange={(e) => update({ label: e.target.value })}
            className="ui-ink ui-line-2 rounded-xl border bg-transparent px-3 py-2 text-sm outline-none"
          />
        </label>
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
