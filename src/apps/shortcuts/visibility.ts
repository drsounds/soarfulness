// GENVÄGAR: a shortcut is shown only while the mode or feature its setting
// belongs to is active, e.g. a REGN dial only while rain is on, a GUNGA dial
// only while swinging.
//
// The rules, in order:
//  1. A setting of a camera mode (by its app, or by its key's prefix:
//     swing*, noclip*, bodyflight*, watercraft*) needs that mode.
//  2. A setting of an app the user switched off (APPS) is hidden.
//  3. Every on/off switch whose name is a shorter prefix of the key must be
//     on: rainAmount needs rainOn; hoodLowerSize needs hoodLowerOn and hoodOn.
//     A switch itself (rainOn) only needs the switches above it, so it stays
//     on screen to turn its feature back on.

export type VisibilityContext = {
  /** Current persisted settings. */
  values: Readonly<Record<string, unknown>>;
  /** The current camera mode ("float", "swing", "noclip", ...). */
  cameraMode: string;
  /** The camera mode a key's app is, when it belongs to a camera-mode app. */
  modeOfKey?: (key: string) => string | undefined;
  /** False when the app that owns the key is switched off. */
  appOnForKey?: (key: string) => boolean;
};

/** Key prefixes that belong to a camera mode even without an app to say so. */
export const MODE_KEY_PREFIXES: Readonly<Record<string, string>> = {
  swing: "swing",
  noclip: "noclip",
  bodyflight: "bodyflight",
  watercraft: "watercraft",
};

/** "hoodLowerSize" → ["hood", "hoodLower"]: every proper camelCase prefix. */
export function camelPrefixes(key: string): string[] {
  const out: string[] = [];
  for (let i = 1; i < key.length; i++) {
    const c = key[i];
    if (c >= "A" && c <= "Z") out.push(key.slice(0, i));
  }
  return out;
}

/** The on/off switches that gate a key (see rule 3), outermost first. */
export function gatingSwitches(key: string, values: Readonly<Record<string, unknown>>): string[] {
  return camelPrefixes(key)
    .map((p) => `${p}On`)
    .filter((sw) => sw !== key && typeof values[sw] === "boolean");
}

export function modeForKey(key: string, ctx: VisibilityContext): string | undefined {
  const fromApp = ctx.modeOfKey?.(key);
  if (fromApp) return fromApp;
  const prefix = camelPrefixes(key)[0] ?? key;
  return MODE_KEY_PREFIXES[prefix];
}

export function isShortcutActive(key: string, ctx: VisibilityContext): boolean {
  const mode = modeForKey(key, ctx);
  if (mode && mode !== ctx.cameraMode) return false;
  if (ctx.appOnForKey && !ctx.appOnForKey(key)) return false;
  return gatingSwitches(key, ctx.values).every((sw) => ctx.values[sw] === true);
}

/** Why a shortcut is hidden right now (for edit mode), or null when it shows. */
export function inactiveReason(
  key: string,
  ctx: VisibilityContext,
): { mode: string } | { switch: string } | { app: true } | null {
  const mode = modeForKey(key, ctx);
  if (mode && mode !== ctx.cameraMode) return { mode };
  if (ctx.appOnForKey && !ctx.appOnForKey(key)) return { app: true };
  const off = gatingSwitches(key, ctx.values).find((sw) => ctx.values[sw] !== true);
  return off ? { switch: off } : null;
}
