import type { LiveUpdateProgress, LiveUpdateState } from "@/lib/liveUpdate";

// Pure helpers for the UPPDATERING settings page: what to say about the
// live-update state, and how far a download has got. No React, no Capacitor,
// so they're unit-tested (liveUpdateStatus.test.ts).

/** What the UPDATE NOW button last did, as shown under it. */
export type ManualUpdate =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "applying" }
  | { kind: "upToDate" }
  | { kind: "busy" }
  | { kind: "needsApk" }
  | { kind: "failedVersion" }
  | { kind: "error"; message: string };

/** i18n key (under dial.liveUpdate.) plus its interpolation values. */
export type StatusText = { key: string; params?: Record<string, string | number> };

/** 0..1, or null while it's still finding out what to download. */
export function progressFraction(p: LiveUpdateProgress | null | undefined): number | null {
  if (!p || p.phase === "checking") return null;
  if (p.phase === "finishing") return 1;
  if (p.totalBytes > 0) return clamp01(p.doneBytes / p.totalBytes);
  if (p.totalFiles > 0) return clamp01(p.doneFiles / p.totalFiles);
  return null;
}

function clamp01(x: number) {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

/** "1.4 MB", "820 kB", "0 kB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 kB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** First 8 characters of a bundle version (they're long hashes). */
export function shortVersion(version: string | null | undefined): string {
  return (version ?? "").slice(0, 8);
}

/** A build time (ISO-8601) as a local date and time, or "" if unknown/unparseable. */
export function formatBuiltAt(iso: string | null | undefined, locale?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The line under the progress bar while a check runs. */
export function progressText(p: LiveUpdateProgress | null | undefined): StatusText {
  if (!p || p.phase === "checking") return { key: "progress.checking" };
  if (p.phase === "finishing") return { key: "progress.finishing" };
  if (p.totalBytes > 0)
    return {
      key: "progress.downloadingBytes",
      params: { done: formatBytes(p.doneBytes), total: formatBytes(p.totalBytes) },
    };
  return { key: "progress.downloadingFiles", params: { done: p.doneFiles, total: p.totalFiles } };
}

/**
 * The status line: the button's own result while there is one, else what the
 * last automatic check found.
 */
export function statusText(
  state: LiveUpdateState | null,
  manual: ManualUpdate,
  formatTime: (epochMs: number) => string,
): StatusText | null {
  switch (manual.kind) {
    case "checking":
      return null; // the progress line says it
    case "applying":
      return { key: "status.applying" };
    case "upToDate":
      return { key: "status.upToDate" };
    case "busy":
      return { key: "status.busy" };
    case "needsApk":
      return { key: "status.needsApk" };
    case "failedVersion":
      return { key: "status.failedVersion" };
    case "error":
      return { key: "status.error", params: { message: manual.message } };
  }
  if (!state || !state.lastCheckAt) return null;
  const time = formatTime(state.lastCheckAt);
  switch (state.lastStatus) {
    case "error":
      return { key: "status.lastError", params: { time, message: state.lastError || "?" } };
    case "skipped":
      return { key: "status.lastSkipped", params: { time } };
    case "ready":
    case "up-to-date":
      return { key: "status.lastOk", params: { time } };
    default:
      return null;
  }
}

/** Turns a rejected check() into a short, readable message. */
export function errorMessage(e: unknown): string {
  const raw =
    e instanceof Error
      ? e.message
      : typeof e === "string"
        ? e
        : (e as { message?: string })?.message;
  const msg = (raw ?? "").trim();
  return msg || "unknown error";
}
