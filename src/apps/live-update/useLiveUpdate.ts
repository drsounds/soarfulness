import { useCallback, useEffect, useState } from "react";
import type { PluginListenerHandle } from "@capacitor/core";
import {
  LiveUpdate,
  liveUpdateAvailable,
  type LiveUpdateAutoApply,
  type LiveUpdateProgress,
  type LiveUpdateState,
} from "@/lib/liveUpdate";
import { errorMessage, type ManualUpdate } from "./liveUpdateStatus";

/**
 * The native live-update state for the settings page, kept current from the
 * plugin's "state" and "progress" events, plus its actions. Inert (available
 * false) outside the Android app.
 */
export function useLiveUpdate() {
  const available = liveUpdateAvailable();
  const [state, setState] = useState<LiveUpdateState | null>(null);
  const [progress, setProgress] = useState<LiveUpdateProgress | null>(null);
  const [manual, setManual] = useState<ManualUpdate>({ kind: "idle" });

  const refresh = useCallback(async () => {
    if (!available) return null;
    try {
      const s = await LiveUpdate.getState();
      setState(s);
      return s;
    } catch {
      return null;
    }
  }, [available]);

  useEffect(() => {
    if (!available) return;
    let alive = true;
    const handles: Promise<PluginListenerHandle>[] = [];
    void refresh().then((s) => alive && s?.progress && setProgress(s.progress));
    // APKs built before the settings page have neither event; addListener
    // still resolves there, it just never fires.
    handles.push(
      LiveUpdate.addListener("state", (s) => {
        if (!alive) return;
        setState(s);
        if (!s.checking) setProgress(null);
      }),
      LiveUpdate.addListener("progress", (p) => alive && setProgress(p)),
      LiveUpdate.addListener("updateReady", () => void refresh()),
    );
    return () => {
      alive = false;
      for (const h of handles) void h.then((x) => x.remove()).catch(() => {});
    };
  }, [available, refresh]);

  /** UPDATE NOW: check the site, download what's new, and switch to it (the app reloads). */
  const updateNow = useCallback(async () => {
    if (!available) return;
    setManual({ kind: "checking" });
    try {
      const r = await LiveUpdate.check({ retryFailed: true });
      const s = await refresh();
      if (s?.pending) {
        setManual({ kind: "applying" });
        await LiveUpdate.apply();
        return; // the web view reloads into the new bundle
      }
      if (r.status === "busy") setManual({ kind: "busy" });
      else if (r.status === "skipped")
        setManual(r.version ? { kind: "failedVersion" } : { kind: "needsApk" });
      else setManual({ kind: "upToDate" });
    } catch (e) {
      setManual({ kind: "error", message: errorMessage(e) });
      void refresh();
    } finally {
      setProgress(null);
    }
  }, [available, refresh]);

  const setPreferences = useCallback(
    async (prefs: { autoCheck?: boolean; autoApply?: LiveUpdateAutoApply }) => {
      if (!available) return;
      // Optimistic, so the row flips at once; the plugin answers with the truth.
      setState((s) => (s ? { ...s, ...prefs } : s));
      try {
        setState(await LiveUpdate.setPreferences(prefs));
      } catch {
        void refresh();
      }
    },
    [available, refresh],
  );

  /** Back to the web app inside the APK (the app reloads). */
  const resetToInstalled = useCallback(async () => {
    if (!available) return;
    setManual({ kind: "applying" });
    try {
      await LiveUpdate.reset();
    } catch (e) {
      setManual({ kind: "error", message: errorMessage(e) });
    }
  }, [available]);

  const busy = manual.kind === "checking" || manual.kind === "applying";
  return {
    available,
    state,
    progress,
    manual,
    busy,
    /** The native side has the settings-page methods (APKs from this change on). */
    hasPreferences: state?.autoApply !== undefined,
    updateNow,
    setPreferences,
    resetToInstalled,
  };
}
