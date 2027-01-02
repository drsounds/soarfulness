// ASSETS: levels and environments
// uploaded and published in Spacify's Soarfulness app, loaded from its
// GraphQL API (drsounds/spacify, docs/soarfulness-assets.md) into the same
// shape appCatalog.ts gives the built-in ones, so every picker, preset and
// shared bath treats them alike.
//
// The address is in public/apps/assets/manifest.json. When the API can't be
// reached the last list it gave is used (kept in localStorage; the files
// themselves are cached by src/sw.ts).
import {
  fetchRemoteEndpoint,
  type AppEnvironmentEntry,
  type AppEnvEra,
  type AppSceneEntry,
} from "@/lib/appCatalog";

export const ASSETS_APP_ID = "assets";

const ENABLED_KEY = "aquafulness:assetsApp:v1";
const CATALOG_KEY = "aquafulness:assetsCatalog:v1";
const ID_PREFIX = "asset-";
const TIMEOUT_MS = 10_000;

export type RemoteAssets = { scenes: AppSceneEntry[]; environments: AppEnvironmentEntry[] };
export const NO_REMOTE_ASSETS: RemoteAssets = { scenes: [], environments: [] };

// Whether a scene/environment id belongs to the assets app. A saved preset or
// a shared bath may name one before (or without) the list having loaded.
export function isRemoteAssetId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(ID_PREFIX);
}

export function loadAssetsAppEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveAssetsAppEnabled(on: boolean) {
  try {
    if (on) {
      window.localStorage.setItem(ENABLED_KEY, "1");
    } else {
      window.localStorage.removeItem(ENABLED_KEY);
      window.localStorage.removeItem(CATALOG_KEY);
    }
  } catch {
    /* quota or privacy mode — ignore */
  }
}

const QUERY = `{
  levels {
    id name format scale
    file { url }
    texture { url }
    position { x y z }
    rotation { x y z }
  }
  environments {
    id name rotationY
    backdrops { era timeOfDay file { url } }
  }
}`;

type Vector3 = { x: number; y: number; z: number };
export type AssetsQueryData = {
  levels: {
    id: string;
    name: string;
    format: "OBJ" | "GLB";
    scale: number;
    file: { url: string };
    texture: { url: string } | null;
    position: Vector3;
    rotation: Vector3;
  }[];
  environments: {
    id: string;
    name: string;
    rotationY: number;
    backdrops: {
      era: "PRESENT" | "FUTURE";
      timeOfDay: "DAY" | "NIGHT";
      file: { url: string };
    }[];
  }[];
};

// Same ids and names as the built-in environments' eras and times: the
// time-travel clock looks for an era called "future".
const ERAS = [
  { key: "PRESENT", id: "present", name: "Nutid" },
  { key: "FUTURE", id: "future", name: "Framtid" },
] as const;
const TIMES = [
  { key: "DAY", id: "day", name: "Dag", timeOfDay: 0.5 },
  { key: "NIGHT", id: "night", name: "Natt", timeOfDay: 0 },
] as const;

const triple = (v: Vector3): [number, number, number] => [v.x, v.y, v.z];

export function toRemoteAssets(data: AssetsQueryData): RemoteAssets {
  return {
    scenes: data.levels.map((level) => ({
      id: `${ID_PREFIX}${level.id}`,
      name: level.name,
      appId: ASSETS_APP_ID,
      remote: {
        format: level.format,
        url: level.file.url,
        textureUrl: level.texture?.url ?? null,
        position: triple(level.position),
        rotation: triple(level.rotation),
        scale: level.scale,
      },
    })),
    environments: data.environments
      .map((env) => ({
        id: `${ID_PREFIX}${env.id}`,
        name: env.name,
        appId: ASSETS_APP_ID,
        eras: ERAS.map(
          (era): AppEnvEra => ({
            id: era.id,
            name: era.name,
            times: TIMES.flatMap((time) => {
              const backdrop = env.backdrops.find(
                (b) => b.era === era.key && b.timeOfDay === time.key,
              );
              return backdrop
                ? [
                    {
                      id: time.id,
                      name: time.name,
                      remote: {
                        url: backdrop.file.url,
                        rotationY: env.rotationY,
                        timeOfDay: time.timeOfDay,
                      },
                    },
                  ]
                : [];
            }),
          }),
        ).filter((era) => era.times.length > 0),
      }))
      .filter((env) => env.eras.length > 0),
  };
}

function loadCachedAssets(): RemoteAssets | null {
  try {
    const raw = window.localStorage.getItem(CATALOG_KEY);
    return raw ? toRemoteAssets(JSON.parse(raw) as AssetsQueryData) : null;
  } catch {
    return null;
  }
}

// The published levels and environments, or the last list loaded on this
// device when the API can't be reached; null when there is neither.
export async function fetchRemoteAssets(): Promise<RemoteAssets | null> {
  try {
    const endpoint = await fetchRemoteEndpoint(ASSETS_APP_ID);
    if (!endpoint) return loadCachedAssets();
    const res = await fetch(`${endpoint}?query=${encodeURIComponent(QUERY)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { data, errors } = (await res.json()) as {
      data?: AssetsQueryData | null;
      errors?: { message: string }[];
    };
    if (!data || errors?.length) throw new Error(errors?.[0]?.message ?? "no data");
    const assets = toRemoteAssets(data);
    try {
      window.localStorage.setItem(CATALOG_KEY, JSON.stringify(data));
    } catch {
      /* quota or privacy mode — ignore */
    }
    return assets;
  } catch (err) {
    console.warn("Could not load the assets app's levels and environments", err);
    return loadCachedAssets();
  }
}
