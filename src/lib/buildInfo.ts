import { formatDistance } from "date-fns";

export function formatBuildAge(builtAt: string, now: number): string {
  return formatDistance(new Date(builtAt), new Date(now), { addSuffix: true });
}
