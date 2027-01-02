---
title: Scenes, imported GLB and decorations
description: Catalog scenes, EGNA SCENER imported .glb scenes, and DEKORATIONER placed .glb models with a gizmo.
---

# Scenes, imported GLB and decorations

## Scenes (SCEN)

`sceneId` and `spawnLocationId` (SPAWN-PLATS) choose a 3D scene from the
content catalog (default `Strandpark2`, spawn `spawn`). The loader effect is
keyed on `[sceneId, sceneAppId]`, loads the `.glb`, applies its manifest
placement (`applyManifest`), and swaps it into `modelRef`; the old model is
freed with `disposeObject`. See [Content apps](../architecture/content-apps.md).
RUMSSTORLEK (`surfaceArea`) and VÄRLDSGRÄNS live in the same `place` group.

## Imported scenes (EGNA SCENER)

IMPORTERA GLB / TA BORT under SCEN. The player imports a `.glb` as a scene.

- `src/lib/userScenes.ts`: IndexedDB `aquafulness-user-scenes` with a `meta`
  store (names, sizes) and a `data` store (bytes). Ids are `user:<uuid>`,
  app id `__user__`.
- Only glTF 2.0 binary is accepted. Limit 300 MB on the web, 64 MB in the
  Android app (bytes cross the native bridge as base64, ~4× memory at peak).
  `DeviceFilesPlugin.openFile` takes `maxBytes` and rejects with `TOO_LARGE`.
- `scenes` in `index.tsx` merges catalog and user scenes. A shared link or
  preset that names a user scene falls back to no scene on another device.
- soarfulness #20 / aqua-wave-dream #230 (both merged).

## Levels and environments from Spacify (ASSETS)

`src/apps/assets/` loads the levels (`.obj`, `.glb`) and environments published in
Spacify's Soarfulness app, through its `soarfulness-assets` GraphQL API
(drsounds/spacify, `docs/soarfulness-assets.md`; the address is in
`public/apps/assets/manifest.json`).

- Off until ASSETS APP, above SCEN, is turned on; nothing is requested before
  that. It also comes on by itself when a shared bath or preset uses one of its
  levels or environments. Switching ASSETS off under APPS rules it out entirely.
- The entries have ids `asset-<id>`, app id `assets` and a `remote` with their
  files' addresses and placement. They appear in the same scene and environment
  lists as the shipped ones, so day/night, eras and SCENPLACERING work on them.
- The on/off choice (`aquafulness:assetsApp:v1`) and the last list
  (`aquafulness:assetsCatalog:v1`) are kept in localStorage, and the files by the
  service worker, so a picked asset still works when the API is down. A level or
  environment that is no longer published falls back to none.

## Scene map (KARTA)

App `src/apps/scene-map`, off by default. KARTA under Place & world shows a
map button on the main view and an OPEN MAP button in settings. KARTKNAPPENS
PLATS (`sceneMapButtonSpot`) puts the button in the top bar (`topbar:map`) or
as a labeled button in the right-hand column (`hud:map`); both are
movable/hideable like the others.

MINIKARTA (`sceneMapMini`, off by default) adds a small map window
(`SceneMiniMap.tsx`, element `hud:minimap`, top left) that stays on screen
even while the rest of the UI fades, centered on the player with spawn
points. Tapping it opens the full map. Settings: size (small/medium/large),
range (metres from the player to the edge, 10–1000), north up or heading up
(`miniMapView.ts`, unit tested) and round or square. It shows the same
top-down image as the full map, drawn once when the scene, its placement or
its decorations change (REDRAW in the full map refreshes it too).

- Opening the map draws the scene from straight above (`topDown.ts`
  `renderTopDown`): one off-screen render of the live scene with everything
  but the scene model, the decorations and the lights hidden, so shader
  programs are reused and SCENPLACERING is already applied. The linear
  read-back is converted to sRGB and leveled so night scenes still read.
  REDRAW draws it again.
- `mapFrame.ts` picks the world rectangle (model + decoration bounds, the
  player and every spawn point, padded, at least 40 m) and converts between
  world x/z and the map (north = -z is up). Unit tested.
- Drag pans, pinch or wheel zooms, tap picks a spot; tapping a spawn point
  picks it with its facing. With KARTA BEKRÄFTA on (default) FLYTTA HIT moves
  the player, off a tap moves straight away.
- The move mirrors respawn: collision reset, pose saved. KARTA HÖJD `keep`
  keeps the current height, `top` lands 1.7 m above the highest visible mesh
  there (water line if there is none or it is under water).

## Decorations (DEKORATIONER)

Place your own `.glb` models in the current scene, right after EGNA SCENER in
the settings, with a PLACERA bar in the HUD.

**Setting:** `decorations` (in `Persisted`, preset scope `miljo`):
scene key (`sceneId`, or `"__ocean__"` for no scene) → `Decoration[]`:

```ts
{ src, position, rotation /* degrees XYZ */, scale /* XYZ */,
  repeat: { count /* XYZ */, spacing /* XYZ */, stepRotY, stepScale },
  visible }
```

`src` is either `"local:deco:<uuid>"` (bytes in IndexedDB
`aquafulness-decorations`, using `createGlbLibrary` from `userScenes.ts`) or
`"data:model/gltf-binary;base64,…"` for models up to
`DECORATION_EMBED_MAX_BYTES` (32 KB). Bath links carry only the current
scene's embedded models, up to 128 KB in total; the bathe route merges link
decorations over the visitor's other scenes.

**Files:**

| File | Role |
| --- | --- |
| `src/apps/decorations/decorations.ts` | Types, sanitizer, link helpers, limits |
| `src/apps/decorations/DecorationLayer.ts` | `DecorationLayer`: a group per decoration with repeated copies, three.js `TransformControls` gizmo (move / rotate / scale) |
| `src/apps/decorations/useDecorations.ts` | Wires the layer to React state and the scene |
| `src/apps/decorations/DecorationPanel.tsx` | `DecorationSettings` and the PLACERA HUD bar |

`index.tsx` is touched only at a few anchor points. `resetToDefaults()` does
**not** clear decorations, on purpose.

**Status:** soarfulness #49 (merged). aqua-wave-dream #248 (open).
