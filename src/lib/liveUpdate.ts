import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

// JS side of the native LiveUpdatePlugin (android/.../LiveUpdatePlugin.java):
// the Android app keeps its bundled copy of this web app up to date with the
// deployed site, downloading new versions in the background and switching to
// them at a quiet moment — see CAPACITOR_APP.md's "Live updates". The
// settings page for it is src/apps/live-update. Nothing here does anything in
// a browser/PWA build.

/** When a downloaded bundle is switched to without asking. */
export type LiveUpdateAutoApply = "launch" | "background" | "now";

export type LiveUpdateProgress = {
  phase: "checking" | "downloading" | "finishing";
  doneFiles: number;
  totalFiles: number;
  /** Bytes fetched so far; files the device already has don't count. */
  doneBytes: number;
  totalBytes: number;
};

export interface LiveUpdateState {
  url: string | null;
  /** Downloaded bundle being served; "" when it's the APK's own. */
  current: string;
  /** Downloaded and waiting to be switched to (or apply()); "" if none. */
  pending: string;
  /** Version of the bundle shipped inside the APK. */
  bundled: string;
  /** The served bundle hasn't confirmed it boots yet (see notifyLiveUpdateReady). */
  trial: boolean;
  // Everything below is missing on APKs built before the settings page existed.
  /** Build times (ISO-8601 UTC) of the served, pending and APK bundles; "" if unknown. */
  currentBuiltAt?: string;
  pendingBuiltAt?: string;
  bundledBuiltAt?: string;
  autoCheck?: boolean;
  autoApply?: LiveUpdateAutoApply;
  /** A check (automatic or by hand) is running. */
  checking?: boolean;
  progress?: LiveUpdateProgress | null;
  /** Epoch ms of the last finished check, 0 if never. */
  lastCheckAt?: number;
  lastStatus?: "" | "up-to-date" | "ready" | "busy" | "skipped" | "error";
  lastVersion?: string;
  lastError?: string;
}

export type LiveUpdateCheckStatus = "up-to-date" | "ready" | "busy" | "skipped";

export interface LiveUpdatePlugin {
  notifyReady(): Promise<void>;
  getState(): Promise<LiveUpdateState>;
  /**
   * Checks the site now; resolves once any download has finished.
   * retryFailed gives a version that was rolled back once another try.
   */
  check(options?: {
    retryFailed?: boolean;
  }): Promise<{ status: LiveUpdateCheckStatus; version: string | null }>;
  /** Switches to a downloaded bundle immediately (reloads the app). */
  apply(): Promise<{ applied: boolean }>;
  /** Drops downloaded bundles and goes back to the APK's own (reloads the app). */
  reset(): Promise<void>;
  /** Kept on the device across launches. */
  setPreferences(prefs: {
    autoCheck?: boolean;
    autoApply?: LiveUpdateAutoApply;
  }): Promise<LiveUpdateState>;
  addListener(
    eventName: "updateReady",
    listener: (event: { version: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "progress",
    listener: (event: LiveUpdateProgress) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "state",
    listener: (event: LiveUpdateState) => void,
  ): Promise<PluginListenerHandle>;
}

export const LiveUpdate = registerPlugin<LiveUpdatePlugin>("LiveUpdate");

/** The native app with live updates (false in browsers and on iOS). */
export function liveUpdateAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LiveUpdate");
}

// Tells the native side this bundle booted fine. A freshly downloaded bundle
// that never calls this is assumed broken and rolled back to the previous
// one, so it must stay early in startup and free of anything that could
// keep it from running.
export function notifyLiveUpdateReady() {
  if (!Capacitor.isNativePlatform()) return;
  LiveUpdate.notifyReady().catch(() => {});
}
