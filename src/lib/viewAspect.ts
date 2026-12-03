export const VIEW_ASPECTS = ["screen", "4:3", "16:9", "9:6", "3:4", "9:16", "1:1"] as const;

export type ViewAspect = (typeof VIEW_ASPECTS)[number];

export const VIEW_ASPECT_STORAGE_KEY = "aquafulness:viewAspect:v1";

export function parseViewAspect(value: unknown): ViewAspect {
  return VIEW_ASPECTS.includes(value as ViewAspect) ? (value as ViewAspect) : "screen";
}

export function loadViewAspect(): ViewAspect {
  if (typeof window === "undefined") return "screen";
  try {
    return parseViewAspect(window.localStorage.getItem(VIEW_ASPECT_STORAGE_KEY));
  } catch {
    return "screen";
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
