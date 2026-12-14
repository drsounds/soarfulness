// GENVÄGAR (main view layout): the saved layout. Plain data, no React.
// Kept per device under its own localStorage key, like the settings layout
// (components/settingsNav.tsx), and exported/imported as its own JSON file.
//
// Two parts: the settings controls the user put on the main view
// (`shortcuts`, kept under that name for old files), and where every main
// view element sits and whether it is hidden (`elements`).

/** The settings row a control drives: its settings group and its label. */
export type ShortcutRow = {
  group: string;
  /** The row label as shown when the control was added. */
  label: string;
  /** The label's i18n key, when found, so the control survives a language change. */
  labelKey?: string;
};

/** A settings control on the main view. */
export type Shortcut = {
  /** Stable id inside the layout. Its element id is `control:<id>`. */
  id: string;
  /** The settings row it drives (any row, persisted key or not). */
  row?: ShortcutRow;
  /** Persisted settings key, when known (mode rules, and the control when the row isn't around). */
  key?: string;
  /** Custom caption; the setting's own label when empty. */
  label?: string;
  /** Show even while the mode/feature the setting belongs to is off. */
  always?: boolean;
};

/**
 * Where a main view element sits: x / y are its offset from where the app
 * puts it, as fractions of the screen's width / height (so a layout carries
 * over between screen sizes). hidden takes it off the main view.
 */
export type ElementLayout = { x?: number; y?: number; hidden?: boolean };

export type ShortcutsConfig = {
  shortcuts: Shortcut[];
  /** Element id (`topbar:settings`, `hud:wind`, `control:<id>`...) → its placement. */
  elements: Record<string, ElementLayout>;
};

export const SHORTCUTS_STORAGE_KEY = "aquafulness:shortcuts:v1";
export const SHORTCUTS_FILE_APP = "aquafulness-shortcuts";
export const SHORTCUTS_FILE_VERSION = 2;
export const MAX_SHORTCUTS = 40;
const MAX_ELEMENTS = 300;

export const DEFAULT_SHORTCUTS_CONFIG: ShortcutsConfig = { shortcuts: [], elements: {} };

export const controlElementId = (shortcutId: string) => `control:${shortcutId}`;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const frac = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : undefined;

let idSeq = 0;
export function newShortcutId(): string {
  idSeq += 1;
  return `s${Date.now().toString(36)}${idSeq.toString(36)}`;
}

function sanitizeRow(raw: unknown): ShortcutRow | undefined {
  if (!isRecord(raw) || typeof raw.group !== "string" || typeof raw.label !== "string") return;
  if (!raw.group || !raw.label.trim()) return;
  const row: ShortcutRow = { group: raw.group, label: raw.label.slice(0, 120) };
  if (typeof raw.labelKey === "string" && raw.labelKey) row.labelKey = raw.labelKey;
  return row;
}

function sanitizeElement(raw: unknown): ElementLayout | undefined {
  if (!isRecord(raw)) return;
  const out: ElementLayout = {};
  const x = frac(raw.x);
  const y = frac(raw.y);
  if (x) out.x = x;
  if (y) out.y = y;
  if (raw.hidden === true) out.hidden = true;
  return Object.keys(out).length ? out : undefined;
}

const sameRow = (a: ShortcutRow | undefined, b: ShortcutRow | undefined) =>
  !!a &&
  !!b &&
  a.group === b.group &&
  (a.labelKey && b.labelKey ? a.labelKey === b.labelKey : a.label === b.label);

/** The control already added for this row (or, without a row, this key). */
export function findShortcut(
  c: ShortcutsConfig,
  target: { row?: ShortcutRow; key?: string },
): Shortcut | undefined {
  return c.shortcuts.find((s) =>
    target.row ? sameRow(s.row, target.row) : !!target.key && !s.row && s.key === target.key,
  );
}

/** Anything (a file, old storage) → a valid layout; drops what it can't read. */
export function sanitizeShortcutsConfig(raw: unknown): ShortcutsConfig {
  if (!isRecord(raw)) return { shortcuts: [], elements: {} };
  const seenIds = new Set<string>();
  const shortcuts: Shortcut[] = [];
  for (const s of Array.isArray(raw.shortcuts) ? raw.shortcuts : []) {
    if (!isRecord(s)) continue;
    const key = typeof s.key === "string" && s.key ? s.key : undefined;
    const row = sanitizeRow(s.row);
    if (!key && !row) continue;
    let id = typeof s.id === "string" && s.id ? s.id : newShortcutId();
    if (seenIds.has(id)) id = newShortcutId();
    seenIds.add(id);
    const out: Shortcut = { id };
    if (row) out.row = row;
    if (key) out.key = key;
    if (typeof s.label === "string" && s.label.trim()) out.label = s.label.trim().slice(0, 40);
    if (s.always === true) out.always = true;
    shortcuts.push(out);
    if (shortcuts.length >= MAX_SHORTCUTS) break;
  }
  const elements: Record<string, ElementLayout> = {};
  if (isRecord(raw.elements)) {
    for (const [id, e] of Object.entries(raw.elements).slice(0, MAX_ELEMENTS)) {
      const el = sanitizeElement(e);
      if (id && el) elements[id] = el;
    }
  }
  // Version 1 layouts: hidden HUD buttons.
  if (Array.isArray(raw.hudHidden)) {
    for (const id of raw.hudHidden) {
      if (typeof id === "string" && id)
        elements[`hud:${id}`] = { ...elements[`hud:${id}`], hidden: true };
    }
  }
  return { shortcuts, elements };
}

// ------------------------------------------------------------- edits ----

/** Adds a control for a row and/or key (a key alone also works, e.g. from a file). */
export function addShortcut(
  c: ShortcutsConfig,
  target: string | { row?: ShortcutRow; key?: string },
): ShortcutsConfig {
  const t = typeof target === "string" ? { key: target } : target;
  if ((!t.row && !t.key) || findShortcut(c, t) || c.shortcuts.length >= MAX_SHORTCUTS) return c;
  const s: Shortcut = { id: newShortcutId() };
  if (t.row) s.row = t.row;
  if (t.key) s.key = t.key;
  return { ...c, shortcuts: [...c.shortcuts, s] };
}

export function removeShortcut(c: ShortcutsConfig, id: string): ShortcutsConfig {
  const elements = { ...c.elements };
  delete elements[controlElementId(id)];
  return { ...c, shortcuts: c.shortcuts.filter((s) => s.id !== id), elements };
}

export function updateShortcut(
  c: ShortcutsConfig,
  id: string,
  patch: Partial<Omit<Shortcut, "id" | "key" | "row">>,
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

function setElement(c: ShortcutsConfig, id: string, el: ElementLayout): ShortcutsConfig {
  const elements = { ...c.elements };
  const clean = sanitizeElement(el);
  if (clean) elements[id] = clean;
  else delete elements[id];
  return { ...c, elements };
}

/** Puts an element at offset (x, y) (fractions of the screen) from its own place. */
export function placeElement(c: ShortcutsConfig, id: string, x: number, y: number) {
  return setElement(c, id, { ...c.elements[id], x, y });
}

export function setElementHidden(c: ShortcutsConfig, id: string, hidden: boolean) {
  return setElement(c, id, { ...c.elements[id], hidden });
}

/** Back to where the app puts it (keeps it hidden if it was). */
export function resetElementPosition(c: ShortcutsConfig, id: string) {
  return setElement(c, id, { hidden: c.elements[id]?.hidden });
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

/** A parsed export file → its layout, or null when it isn't a main view layout file. */
export function fromShortcutsFile(raw: unknown): ShortcutsConfig | null {
  if (!isRecord(raw) || raw.app !== SHORTCUTS_FILE_APP || !isRecord(raw.config)) return null;
  if (typeof raw.version === "number" && raw.version > SHORTCUTS_FILE_VERSION) return null;
  return sanitizeShortcutsConfig(raw.config);
}

export function shortcutsFileName(date = new Date()): string {
  return `aquafulness-main-view-${date.toISOString().slice(0, 10)}.json`;
}
