export type CustomWaterType = {
  name: string;
  color: string;
  opacity: number;
};

export const MAX_CUSTOM_WATER_TYPES = 12;
export const DEFAULT_CUSTOM_WATER_TYPE_COLOR = "#2a89b8";

export function sanitizeCustomWaterTypes(raw: unknown): CustomWaterType[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_CUSTOM_WATER_TYPES).flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 40) : "";
    const color =
      typeof item.color === "string" && /^#[\da-f]{6}$/i.test(item.color)
        ? item.color
        : DEFAULT_CUSTOM_WATER_TYPE_COLOR;
    const opacity =
      typeof item.opacity === "number" && Number.isFinite(item.opacity)
        ? Math.max(0, Math.min(1, item.opacity))
        : 1;
    return [{ name: name || "Custom water", color, opacity }];
  });
}
