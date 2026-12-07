---
title: Streams and whirlpools (STRÖMMAR)
description: Scenes mark water currents and whirlpools with named objects; streams carry the bather and whirlpools pull them in.
---

# Streams and whirlpools (STRÖMMAR)

A scene author marks the water's motion with objects in the `.glb`. The
`streamify` app finds them by name when the scene loads, hides them, and
turns them into currents.

| Object name contains | What it is |
| --- | --- |
| `stream` | A current. It flows along the object's **local X axis** and covers the object's own bounds (length along X, width along Z), and keeps acting, more weakly, out to `streamifyReach` beyond them. |
| `whirlpool` | A whirlpool, centred on the object. The larger of its width and depth is its radius. A name with both words is a whirlpool. |

Names are matched without regard to case, so `stream-2-stream.001` and
`Whirlpool` both work. The model's root is never a marker.

## Streams

The bather is carried along the flow at `streamifySpeed` (m/s, at full strength,
set in the STRÖMMAR dials). Strength is 1 anywhere inside a stream's bounds and
falls off with the distance to the nearest one, out to `streamifyReach`.
Every stream in reach contributes, weighted by closeness, so the direction
turns smoothly from one arrow to the next: a row of arrows, even with gaps
between them, forms a path. Two copies of the same stream do not run twice as
fast, and opposing streams cancel. While carried, an **EXIT CURRENT** button
appears at the bottom of the screen; it lets go until the bather has left
the stream's reach.

## Whirlpools

- The water is drawn as a funnel at the object's position in **every** camera
  mode, whether or not TORNADO is on, and the camera rides its surface.
- Within its **reach** (`streamifyWhirlpoolReach` × the radius) it pulls the
  bather inward and swirls them round the centre. The push grows as they get
  closer, scaled by `streamifyWhirlpoolPull`.
- Crossing into its throat (the object's radius) switches the whirlpool mode
  (TORNADO) on. Its speed, radius, direction, opening and sequence dials
  work as usual.
- An **EXIT WHIRLPOOL** button appears at the bottom of the screen anywhere
  inside the reach. It switches the whirlpool mode off and ignores that
  whirlpool until the bather is clear of its reach.

The ocean shader draws one scene whirlpool at a time: the one nearest the
bather.

| Setting | UI | Default |
| --- | --- | --- |
| `streamifyOn` | STRÖMMAR & VIRVLAR | on |
| `streamifySpeed` | STRÖMHASTIGHET (m/s) | 4 |
| `streamifyWhirlpoolPull` | VIRVELNS DRAGKRAFT | 100 % |
| `streamifyWhirlpoolReach` | VIRVELNS RÄCKVIDD (× radius) | 3 |
| `streamifyReach` | STRÖMMENS RÄCKVIDD: how far (m) beyond its bounds a stream still acts, fading with distance | 40 m |
| `streamifyWaveFollow` | VÅGOR FÖLJER STRÖMMEN: turn the wave direction to the flow of the nearby stream, by its strength, easing in and out over a couple of seconds | on |
| `streamifyFaceFlow` | TITTA MED STRÖMMEN: ease the view round to look along the current while carried | off |
| `streamifyShowMarkers` | VISA MARKÖROBJEKT (keeps the marker objects visible) | off |

**Files:** `src/apps/streamify/StreamField.ts` (pure maths, tested in
`StreamField.test.ts`), `SceneFlowMarkers.ts` (finds the objects),
`StreamifyRuntime.ts`, `StreamifyPanel.tsx`. The sample scene is the
`streamify` content pack in `public/apps/streamify/`.

**How it works:** `StreamifyRuntime.step()` runs in the physics step right
after HAVSDRIFT and returns a displacement that the host adds to `posRef` and
the camera together. Because TORNADO orbits `posRef`, the pull draws the
orbit's centre onto the whirlpool. The funnel is a second, local vortex
block in the ocean shader (`uSceneWhirlpool`), mirrored by
`sceneWhirlpoolY()` in `routes/index.tsx` so buoyancy follows the same
surface.
