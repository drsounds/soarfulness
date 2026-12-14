import { useLayoutEffect, useSyncExternalStore } from "react";
import { normalizeLabel } from "./targets";

// GENVÄGAR: live settings rows. While a shortcut points at a settings row,
// the host renders that row's settings group off screen in "shortcut host"
// mode. Every SettingRow rendered there registers its live props here
// (value, +/-, slider, option list) instead of drawing itself, so the main
// view can drive any row exactly the way its own settings dialog does, even
// rows with custom handlers, scaled values or no persisted key of their own.
// A row only registers while the settings UI would show it, which is what
// makes a shortcut follow its mode: RAIN AMOUNT exists only while it rains.

export type RowProps = {
  label: string;
  value: string;
  rawValue?: number;
  onDec: () => void;
  onInc: () => void;
  onSet?: (v: number) => void;
  mode?: "number" | "cycle";
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  selectedIndex?: number;
  onSelectIndex?: (i: number) => void;
};

export function rowId(group: string | null, label: string): string {
  return `${group ?? ""}::${normalizeLabel(label)}`;
}

/** What a drawn shortcut shows; the callbacks are swapped in without a redraw. */
function displaySig(p: RowProps): string {
  return [
    p.label,
    p.value,
    p.rawValue,
    p.mode,
    p.min,
    p.max,
    p.step,
    p.selectedIndex,
    p.options?.join("\u0001"),
  ].join("\u0002");
}

class RowRegistry {
  private rows = new Map<string, RowProps>();
  private sigs = new Map<string, string>();
  private owners = new Map<string, symbol>();
  private listeners = new Set<() => void>();
  private version = 0;
  private pending = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  get(id: string): RowProps | undefined {
    return this.rows.get(id);
  }

  private changed() {
    this.version++;
    if (this.pending) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      for (const fn of this.listeners) fn();
    });
  }

  set(id: string, owner: symbol, props: RowProps) {
    // Two rows with the same label in one group: the first one keeps it.
    const current = this.owners.get(id);
    if (current && current !== owner) return;
    this.owners.set(id, owner);
    this.rows.set(id, props);
    const sig = displaySig(props);
    if (this.sigs.get(id) !== sig) {
      this.sigs.set(id, sig);
      this.changed();
    }
  }

  delete(id: string, owner: symbol) {
    if (this.owners.get(id) !== owner) return;
    this.owners.delete(id);
    this.rows.delete(id);
    this.sigs.delete(id);
    this.changed();
  }
}

export const rowRegistry = new RowRegistry();

/** Re-renders when a registered row appears, goes away or changes what it shows. */
export function useRowRegistry(): RowRegistry {
  useSyncExternalStore(rowRegistry.subscribe, rowRegistry.getVersion, rowRegistry.getVersion);
  return rowRegistry;
}

/**
 * Called by SettingRow on every render; registers it when it renders inside
 * the shortcut host (`group` non-null), does nothing otherwise.
 */
export function useRegisterRow(group: string | null, owner: symbol, props: RowProps | null) {
  const id = props && group !== null ? rowId(group, props.label) : null;
  useLayoutEffect(() => {
    if (id && props) rowRegistry.set(id, owner, props);
  });
  useLayoutEffect(() => {
    if (!id) return;
    return () => rowRegistry.delete(id, owner);
  }, [id, owner]);
}
