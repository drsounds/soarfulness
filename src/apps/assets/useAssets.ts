import { useEffect, useRef, useState } from "react";
import {
  fetchRemoteAssets,
  isRemoteAssetId,
  loadAssetsAppEnabled,
  saveAssetsAppEnabled,
  type RemoteAssets,
} from "./remoteAssets";

export type AssetsControls = {
  /** Whether the app is on under APPS (and in this edition). */
  available: boolean;
  on: boolean;
  toggle: (on: boolean) => void;
};

type Selection = {
  available: boolean;
  sceneId: string | null;
  envId: string | null;
  clearScene: () => void;
  clearEnv: () => void;
};

// Loads the published levels and environments while the app is on. Separate
// from the bundled catalog, so a slow or unreachable API never holds up the
// built-in scenes. `assets` is null while the app is off, loading, or its
// list couldn't be loaded.
export function useAssets({ available, sceneId, envId, clearScene, clearEnv }: Selection): {
  assets: RemoteAssets | null;
  controls: AssetsControls;
} {
  const [enabled, setEnabled] = useState(loadAssetsAppEnabled);
  const [assets, setAssets] = useState<RemoteAssets | null>(null);
  const remoteScene = isRemoteAssetId(sceneId);
  const remoteEnv = isRemoteAssetId(envId);
  // A preset or shared bath that uses one of its levels or environments needs
  // the app too, whether or not the player turned it on.
  const on = available && (enabled || remoteScene || remoteEnv);

  const clearRef = useRef({ clearScene, clearEnv });
  clearRef.current = { clearScene, clearEnv };

  useEffect(() => {
    if (!on) {
      setAssets(null);
      return;
    }
    let alive = true;
    void fetchRemoteAssets().then((list) => {
      if (alive && list) setAssets(list);
    });
    return () => {
      alive = false;
    };
  }, [on]);

  // Drop a selected level that is no longer published, and any selection of
  // the app's while it's switched off under APPS. (An environment that is gone
  // is repaired with the built-in ones in routes/index.tsx.)
  const sceneGone = remoteScene && !!assets && !assets.scenes.some((s) => s.id === sceneId);
  useEffect(() => {
    if (sceneGone || (remoteScene && !available)) clearRef.current.clearScene();
    if (remoteEnv && !available) clearRef.current.clearEnv();
  }, [sceneGone, remoteScene, remoteEnv, available]);

  const toggle = (next: boolean) => {
    setEnabled(next);
    saveAssetsAppEnabled(next);
    if (next) return;
    if (remoteScene) clearScene();
    if (remoteEnv) clearEnv();
  };

  return { assets, controls: { available, on, toggle } };
}
