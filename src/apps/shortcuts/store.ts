import { useSyncExternalStore } from "react";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  SHORTCUTS_STORAGE_KEY,
  sanitizeShortcutsConfig,
  type ShortcutsConfig,
} from "./config";
import type { ShortcutTarget } from "./targets";

// GENVÄGAR: one module-level store shared by the settings rows (long-press
// menu), the main view (tray, HUD column, pencil) and the settings panel, so
// none of them needs a React provider threaded through routes/index.tsx.

export type MenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
};

export type MenuRequest = {
  /** Where the press was (viewport px); the menu opens next to it. */
  x: number;
  y: number;
  title: string;
  items: MenuItem[];
};

/** label → keys, plus each key's target; set by the host every render. */
export type ShortcutResolver = {
  /** Settings keys a row with this on-screen label (in this settings group) controls. */
  keysForLabel(label: string, group: string | null): string[];
  target(key: string): ShortcutTarget | undefined;
};

type State = {
  config: ShortcutsConfig;
  /** Layout edit mode (the pencil). Not saved. */
  editing: boolean;
  menu: MenuRequest | null;
  toast: string | null;
};

function readStored(storage: Storage | undefined): ShortcutsConfig {
  try {
    const raw = storage?.getItem(SHORTCUTS_STORAGE_KEY);
    return raw ? sanitizeShortcutsConfig(JSON.parse(raw)) : { ...DEFAULT_SHORTCUTS_CONFIG };
  } catch {
    return { ...DEFAULT_SHORTCUTS_CONFIG };
  }
}

export class ShortcutsStore {
  private state: State;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  resolver: ShortcutResolver | null = null;
  /** Set by the host: what entering edit mode should also do (close settings). */
  onEnterEdit: (() => void) | null = null;

  constructor(private storage: Storage | undefined) {
    this.state = { config: readStored(storage), editing: false, menu: null, toast: null };
  }

  get = (): State => this.state;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    for (const fn of this.listeners) fn();
  }

  setConfig(update: ShortcutsConfig | ((c: ShortcutsConfig) => ShortcutsConfig)) {
    const config = typeof update === "function" ? update(this.state.config) : update;
    if (config === this.state.config) return;
    this.emit({ config });
    try {
      this.storage?.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // private mode / full storage: keep it for this session only
    }
  }

  setEditing(editing: boolean) {
    if (editing && !this.state.editing) this.onEnterEdit?.();
    this.emit({ editing, menu: null });
  }

  openMenu(menu: MenuRequest) {
    this.emit({ menu });
  }

  closeMenu() {
    if (this.state.menu) this.emit({ menu: null });
  }

  showToast(toast: string) {
    clearTimeout(this.toastTimer);
    this.emit({ toast });
    this.toastTimer = setTimeout(() => this.emit({ toast: null }), 1800);
  }
}

export const shortcutsStore = new ShortcutsStore(
  typeof window === "undefined" ? undefined : window.localStorage,
);

// The server renders (and the client hydrates) the main view without a saved
// layout; the stored one is applied right after hydration, so the markup
// always matches.
const SERVER_STATE: State = {
  config: DEFAULT_SHORTCUTS_CONFIG,
  editing: false,
  menu: null,
  toast: null,
};
const getServerState = () => SERVER_STATE;

export function useShortcutsState(): State {
  return useSyncExternalStore(shortcutsStore.subscribe, shortcutsStore.get, getServerState);
}
