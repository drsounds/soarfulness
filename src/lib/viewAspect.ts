export const VIEW_ASPECTS = ["screen", "4:3", "16:9", "9:6", "3:4", "9:16", "1:1"] as const;

export type ViewAspect = (typeof VIEW_ASPECTS)[number];

export const VIEW_ASPECT_STORAGE_KEY = "aquafulness:viewAspect:v1";
export const VIEW_UI_MODE_STORAGE_KEY = "aquafulness:viewUiMode:v1";

export const VIEW_UI_MODES = ["follow", "independent"] as const;

export type ViewUiMode = (typeof VIEW_UI_MODES)[number];

export function parseViewAspect(value: unknown): ViewAspect {
  return VIEW_ASPECTS.includes(value as ViewAspect) ? (value as ViewAspect) : "screen";
}

export function loadViewAspect(): ViewAspect {
  if (typeof window === "undefined") return "screen";
  if (consumeViewAspectResetFromUrl()) return "screen";
  try {
    return parseViewAspect(window.localStorage.getItem(VIEW_ASPECT_STORAGE_KEY));
  } catch {
    return "screen";
  }
}

export function parseViewUiMode(value: unknown): ViewUiMode {
  return VIEW_UI_MODES.includes(value as ViewUiMode) ? (value as ViewUiMode) : "follow";
}

export function loadViewUiMode(): ViewUiMode {
  if (typeof window === "undefined") return "follow";
  try {
    return parseViewUiMode(window.localStorage.getItem(VIEW_UI_MODE_STORAGE_KEY));
  } catch {
    return "follow";
  }
}

export function getViewAspectStyle(aspect: ViewAspect) {
  if (aspect === "screen") return undefined;
  const [width, height] = aspect.split(":").map(Number);
  return {
    width: `min(100vw, calc(100dvh * ${width / height}))`,
    aspectRatio: `${width} / ${height}`,
    maxHeight: "100dvh",
  };
}

/**
 * Query/hash flag that resets only the view aspect + overlay layout on load,
 * for when a ratio left the settings button out of reach:
 * `?resetAspect` or `#resetAspect`.
 */
export const VIEW_ASPECT_RESET_PARAM = "resetAspect";

/** True when the URL asks for an aspect reset (`?resetAspect` / `#resetAspect`). */
export function urlRequestsViewAspectReset(search: string, hash: string): boolean {
  if (new URLSearchParams(search).has(VIEW_ASPECT_RESET_PARAM)) return true;
  const h = hash.replace(/^#/, "");
  return h.split(/[&?]/).some((part) => part.split("=")[0] === VIEW_ASPECT_RESET_PARAM);
}

/** Keyboard escape hatch: Ctrl/Cmd + Shift + 0. */
export function isViewAspectResetShortcut(e: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    (e.ctrlKey || e.metaKey) &&
    e.shiftKey &&
    !e.altKey &&
    (e.code === "Digit0" || e.key === "0" || e.key === ")")
  );
}

/**
 * Clears only the view aspect + overlay layout preferences. No other
 * setting is touched.
 */
export function clearStoredViewAspect() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(VIEW_ASPECT_STORAGE_KEY);
    window.localStorage.removeItem(VIEW_UI_MODE_STORAGE_KEY);
  } catch {
    // Storage unavailable: the in-memory reset still applies.
  }
}

/**
 * Runs once at startup: when the URL carries the reset flag, clears the
 * stored aspect and strips the flag from the address bar so a reload or a
 * bookmark doesn't keep resetting.
 */
export function consumeViewAspectResetFromUrl(): boolean {
  if (typeof window === "undefined") return false;
  const { search, hash, pathname } = window.location;
  if (!urlRequestsViewAspectReset(search, hash)) return false;
  clearStoredViewAspect();
  try {
    const params = new URLSearchParams(search);
    params.delete(VIEW_ASPECT_RESET_PARAM);
    const h = hash
      .replace(/^#/, "")
      .split("&")
      .filter((part) => part.split("=")[0] !== VIEW_ASPECT_RESET_PARAM)
      .join("&");
    const qs = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}${qs ? `?${qs}` : ""}${h ? `#${h}` : ""}`,
    );
  } catch {
    // Leaving the flag in the URL is harmless.
  }
  return true;
}
