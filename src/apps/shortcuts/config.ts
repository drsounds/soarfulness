// GENVÄGAR (main view shortcuts): the saved layout. Plain data, no React.
// Kept per device under its own localStorage key, like the settings layout
// (components/settingsNav.tsx), and exported/imported as its own JSON file.

export type ShortcutStyle = "chip" | "slider";

export type Shortcut = {
  /** Stable id inside the layout. */
  id: string;
  /** Persisted settings key the shortcut controls. */
  key: string;
  /** chip = label + value (tap to toggle / cycle / open a slider); slider = slider always shown. */
  style: ShortcutStyle;
  /** Custom caption; the setting's own label when empty. */
  label?: string;
  /** Show even while the mode/feature the setting belongs to is off. */
  always?: boolean;
};

export type TrayPosition = "top" | "left" | "bottom";
export type HudSide = "right" | "left";

export type ShortcutsConfig = {
  shortcuts: Shortcut[];
  /** Where the shortcut tray sits on the main view. */
  trayPosition: TrayPosition;
  /** HUD button ids (the mode/toggle column) in the user's order; unknown ids are ignored. */
  hudOrder: string[];
  /** HUD button ids the user removed from the main view. */
  hudHidden: string[];
  /** Which screen edge the HUD button column sits on. */
  hudSide: HudSide;
};

export const SHORTCUTS_STORAGE_KEY = "aquafulness:shortcuts:v1";
export const SHORTCUTS_FILE_APP = "aquafulness-shortcuts";
export const SHORTCUTS_FILE_VERSION = 1;
export const MAX_SHORTCUTS = 40;

export const DEFAULT_SHORTCUTS_CONFIG: ShortcutsConfig = {
  shortcuts: [],
  trayPosition: "top",
  hudOrder: [],
  hudHidden: [],
  hudSide: "right",
};

const TRAY_POSITIONS: readonly TrayPosition[] = ["top", "left", "bottom"];
const HUD_SIDES: readonly HudSide[] = ["right", "left"];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const idList = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((s): s is string => typeof s === "string" && s.length > 0))].slice(
        0,
        100,
      )
    : [];

let idSeq = 0;
export function newShortcutId(): string {
  idSeq += 1;
  return `s${Date.now().toString(36)}${idSeq.toString(36)}`;
}

/** Anything (a file, old storage) → a valid layout; drops what it can't read. */
export function sanitizeShortcutsConfig(raw: unknown): ShortcutsConfig {
  if (!isRecord(raw)) return { ...DEFAULT_SHORTCUTS_CONFIG };
  const seenIds = new Set<string>();
  const shortcuts: Shortcut[] = [];
  for (const s of Array.isArray(raw.shortcuts) ? raw.shortcuts : []) {
    if (!isRecord(s) || typeof s.key !== "string" || !s.key) continue;
    let id = typeof s.id === "string" && s.id ? s.id : newShortcutId();
    if (seenIds.has(id)) id = newShortcutId();
    seenIds.add(id);
    const out: Shortcut = { id, key: s.key, style: s.style === "slider" ? "slider" : "chip" };
    if (typeof s.label === "string" && s.label.trim()) out.label = s.label.trim().slice(0, 40);
    if (s.always === true) out.always = true;
    shortcuts.push(out);
    if (shortcuts.length >= MAX_SHORTCUTS) break;
  }
  return {
    shortcuts,
    trayPosition: TRAY_POSITIONS.includes(raw.trayPosition as TrayPosition)
      ? (raw.trayPosition as TrayPosition)
      : DEFAULT_SHORTCUTS_CONFIG.trayPosition,
    hudOrder: idList(raw.hudOrder),
    hudHidden: idList(raw.hudHidden),
    hudSide: HUD_SIDES.includes(raw.hudSide as HudSide)
      ? (raw.hudSide as HudSide)
      : DEFAULT_SHORTCUTS_CONFIG.hudSide,
  };
}

// ------------------------------------------------------------- edits ----

export function addShortcut(c: ShortcutsConfig, key: string): ShortcutsConfig {
  if (c.shortcuts.some((s) => s.key === key) || c.shortcuts.length >= MAX_SHORTCUTS) return c;
  return { ...c, shortcuts: [...c.shortcuts, { id: newShortcutId(), key, style: "chip" }] };
}

export function removeShortcutByKey(c: ShortcutsConfig, key: string): ShortcutsConfig {
  return { ...c, shortcuts: c.shortcuts.filter((s) => s.key !== key) };
}

export function removeShortcut(c: ShortcutsConfig, id: string): ShortcutsConfig {
  return { ...c, shortcuts: c.shortcuts.filter((s) => s.id !== id) };
}

export function updateShortcut(
  c: ShortcutsConfig,
  id: string,
  patch: Partial<Omit<Shortcut, "id" | "key">>,
): ShortcutsConfig {
  return {
    ...c,
    shortcuts: c.shortcuts.map((s) => {
      if (s.id !== id) return s;
      const next: Shortcut = { ...s, ...patch };
      if (!next.label?.trim()) delete next.label;
      if (!next.always) delete next.always;
      return next;
    }),
  };
}

/** Moves item `index` by `delta` places (clamped). */
export function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const out = [...list];
  const to = Math.max(0, Math.min(out.length - 1, index + delta));
  if (index < 0 || index >= out.length || to === index) return out;
  const [item] = out.splice(index, 1);
  out.splice(to, 0, item);
  return out;
}

export function moveShortcut(c: ShortcutsConfig, id: string, delta: number): ShortcutsConfig {
  const i = c.shortcuts.findIndex((s) => s.id === id);
  return { ...c, shortcuts: moveItem(c.shortcuts, i, delta) };
}

/**
 * The HUD buttons in the user's order: ids from `hudOrder` first (those still
 * present), then any button the layout doesn't know yet, in the app's order.
 */
export function orderHudIds(defaultIds: readonly string[], hudOrder: readonly string[]): string[] {
  const present = new Set(defaultIds);
  const ordered = hudOrder.filter((id) => present.has(id));
  const seen = new Set(ordered);
  return [...ordered, ...defaultIds.filter((id) => !seen.has(id))];
}

export function moveHudItem(
  c: ShortcutsConfig,
  defaultIds: readonly string[],
  id: string,
  delta: number,
): ShortcutsConfig {
  const order = orderHudIds(defaultIds, c.hudOrder);
  return { ...c, hudOrder: moveItem(order, order.indexOf(id), delta) };
}

export function setHudHidden(c: ShortcutsConfig, id: string, hidden: boolean): ShortcutsConfig {
  const rest = c.hudHidden.filter((h) => h !== id);
  return { ...c, hudHidden: hidden ? [...rest, id] : rest };
}

// -------------------------------------------------------------- files ----

export type ShortcutsFile = {
  app: typeof SHORTCUTS_FILE_APP;
  version: number;
  exportedAt: string;
  config: ShortcutsConfig;
};

export function toShortcutsFile(c: ShortcutsConfig): ShortcutsFile {
  return {
    app: SHORTCUTS_FILE_APP,
    version: SHORTCUTS_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    config: c,
  };
}

/** A parsed export file → its layout, or null when it isn't a shortcuts file. */
export function fromShortcutsFile(raw: unknown): ShortcutsConfig | null {
  if (!isRecord(raw) || raw.app !== SHORTCUTS_FILE_APP || !isRecord(raw.config)) return null;
  if (typeof raw.version === "number" && raw.version > SHORTCUTS_FILE_VERSION) return null;
  return sanitizeShortcutsConfig(raw.config);
}

export function shortcutsFileName(date = new Date()): string {
  return `aquafulness-shortcuts-${date.toISOString().slice(0, 10)}.json`;
}
