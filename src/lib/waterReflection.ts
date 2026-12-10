export const SKYBOX_SURFACE_ID = "__skybox__";

export function waterReflectionOptions(surfaces: { id: string }[]): (string | null)[] {
  return [null, SKYBOX_SURFACE_ID, ...surfaces.map((surface) => surface.id)];
}

export function availableWaterReflection(
  current: string | null,
  surfaces: { id: string }[],
): string | null {
  return current && waterReflectionOptions(surfaces).includes(current) ? current : null;
}

export function cycleWaterReflection(
  current: string | null,
  surfaces: { id: string }[],
  direction: number,
): string | null {
  const options = waterReflectionOptions(surfaces);
  const index = Math.max(0, options.indexOf(current));
  return options[(index + direction + options.length) % options.length];
}
