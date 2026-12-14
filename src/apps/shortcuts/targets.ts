// GENVÄGAR: what a shortcut needs to know about a setting to draw a control
// for it on the main view (kind, label, range, options), and the lookup from
// a settings row's on-screen label back to the settings key it controls.

export type ShortcutTarget = {
  key: string;
  kind: "bool" | "number" | "enum";
  /** The row's label in the app's language. */
  label: string;
  min?: number;
  max?: number;
  /** EXTREME max, when the setting has one. */
  hardMax?: number;
  step: number;
  int: boolean;
  options?: readonly string[];
};

/** A settings row the label index knows: its i18n label key and settings key. */
export type LabelledRow = { key: string; label: string };

/**
 * On-screen label → settings keys. Several rows can share a label ("VOLUME"),
 * so the value is a list; `groupOf` lets a row's settings group pick one.
 */
export function buildLabelIndex(
  rows: readonly LabelledRow[],
  translate: (i18nKey: string) => string,
): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const row of rows) {
    const text = normalizeLabel(translate(row.label));
    if (!text) continue;
    const list = index.get(text) ?? [];
    if (!list.includes(row.key)) list.push(row.key);
    index.set(text, list);
  }
  return index;
}

export function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLocaleUpperCase();
}

/**
 * Keys for a row label; when several share it, the ones whose settings group
 * (groupOf) matches the row's group win.
 */
export function resolveRowKeys(
  index: Map<string, string[]>,
  label: string,
  group: string | null,
  groupOf: (key: string) => string | undefined,
): string[] {
  const keys = index.get(normalizeLabel(label)) ?? [];
  if (keys.length < 2 || !group) return keys;
  const inGroup = keys.filter((k) => groupOf(k) === group);
  return inGroup.length ? inGroup : keys;
}

/** Slider range for a number target, widened to include the current value. */
export function numberRange(t: ShortcutTarget, value: number): { min: number; max: number } {
  const v = Number.isFinite(value) ? value : 0;
  const min = Math.min(t.min ?? Math.min(0, v), v);
  let max = t.max ?? Math.max(Math.abs(v) * 2, 1);
  if (v > max) max = t.hardMax !== undefined && v <= t.hardMax ? t.hardMax : v;
  if (max <= min) max = min + 1;
  return { min, max };
}

function decimals(step: number): number {
  if (!(step > 0) || Number.isInteger(step)) return 0;
  const s = String(step);
  const dot = s.indexOf(".");
  return dot < 0 ? Math.min(4, Math.max(0, -Math.floor(Math.log10(step)))) : s.length - dot - 1;
}

/** Readout for a value on a shortcut chip. */
export function formatShortcutValue(
  t: ShortcutTarget,
  value: unknown,
  onOff: { on: string; off: string },
): string {
  if (t.kind === "bool") return value ? onOff.on : onOff.off;
  if (t.kind === "enum") return String(value ?? "").toUpperCase();
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "–";
  return n.toFixed(t.int ? 0 : Math.min(3, decimals(t.step)));
}

/** The next option of an enum target (wraps). */
export function nextOption(t: ShortcutTarget, value: unknown): string | undefined {
  const list = t.options ?? [];
  if (!list.length) return undefined;
  const i = list.indexOf(String(value));
  return list[(i + 1) % list.length];
}

/** Snaps a slider value to the target's step. */
export function snapToStep(t: ShortcutTarget, v: number): number {
  const step = t.step > 0 ? t.step : 0.01;
  const base = t.min ?? 0;
  const snapped = base + Math.round((v - base) / step) * step;
  return t.int ? Math.round(snapped) : +snapped.toFixed(Math.min(6, decimals(step) + 1));
}
