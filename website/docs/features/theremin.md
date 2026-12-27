---
title: Theremin
description: Play a theremin with your hands in front of the camera, over the water, while you bathe.
---

# Theremin

Settings group **Theremin** (bather), app `theremin`. The camera picture lies over the water, a
theremin stands in it, and your hands play it: one near the rod sets the pitch, the other over the
loop sets the volume. The instrument, hand tracking and voice come from
[Thereminen](https://github.com/drsounds/thereminen).

It works in every camera mode. The picture, the instrument and the hands are drawn with their own
still camera on top of the finished frame, so waves and turning never move the instrument.

## Who watches your hands

| `thereminSource`    | What watches                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `roaming` (default) | The [Roaming](https://github.com/drsounds/roaming-android-app) app, with its native tracking. Android only. |
| `camera`            | The legacy mode: the camera and MediaPipe models in the page. Works everywhere, but is slow on phones.      |

Outside an Android app with `RoamingBodyPlugin`, the theremin always uses the legacy mode
(`sourceOf()` in `settings.ts`); the stored choice is kept.

With Roaming, start its tracking with **Body and finger tracking** switched on and come back. The
status line says what is missing, with a button that opens Roaming. The camera here stays closed,
since Android gives it to one app at a time, so no picture lies over the water and the camera's
dials are hidden. Roaming's **Floating camera view** can show you in a small window. Its steps and
movements can play too, see [Bodymin](bodymin.md#steps-and-movements).

Roaming sends the same values as a broadcast and through a bound service. The plugin uses the bound
service, because broadcasts wait in a queue shared with every other app. `RoamingFeed.ts` keeps only
the newest picture, so the sound never falls behind.

## Settings

| Key                                                                                                          | UI label (en)                                 | Default                                  |                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `thereminOn`                                                                                                 | PLAY THE THEREMIN                             | off                                      | Always off when the app starts, so the camera only opens when somebody switches it on.                                      |
| `thereminCamera`                                                                                             | CAMERA                                        | `user`                                   | Legacy mode: `user` (front), `environment` (back) or `off` (touch only).                                                    |
| `thereminVideoOpacity`                                                                                       | CAMERA OPACITY                                | 0.5                                      | 0 shows only the instrument and the glowing hands.                                                                          |
| `thereminBgRemoval`                                                                                          | REMOVE BACKGROUND                             | on                                       | Keeps the person and cuts the room away. The picture stays hidden until the model has loaded, so the room never flashes by. |
| `thereminBgSoftness`                                                                                         | SOFT EDGE                                     | 0.4                                      | Width of the edge around the person.                                                                                        |
| `thereminTouch`                                                                                              | PLAY BY TOUCH                                 | off                                      | Fingers or the mouse on the water play instead of turning the view. Always on when the camera is `off`.                     |
| `thereminHandsOn`, `thereminInstrumentOpacity`, `thereminGuideOn`                                            | GLOWING HANDS, INSTRUMENT OPACITY, NOTE MARKS | on, 0.6, on                              | What is drawn. At 0 the instrument is hidden but still plays.                                                               |
| `thereminSize`, `thereminX`, `thereminY`, `thereminLeftHanded`                                               | SIZE, POSITION, LEFT-HANDED                   | 1, 0, -0.55, off                         | Where the instrument stands.                                                                                                |
| `thereminVolume`, `thereminWave`, `thereminBrightness`, `thereminVibrato`, `thereminReverb`, `thereminGlide` | VOLUME, SOUND, ...                            |                                          | The voice. Muted by the app's sound button like everything else.                                                            |
| `thereminScale`, `thereminRoot`, `thereminCorrection`, `thereminLow`, `thereminHigh`, `thereminReach`        | SCALE, ROOT NOTE, PULL TO THE SCALE, ...      | A minor pentatonic, 0.6, A2 to A5, 30 cm | The notes, and how far from the rod they reach.                                                                             |
| `thereminLoneHand`, `thereminPinch`                                                                          | VOLUME WITH ONE HAND, PINCH TO PLAY           | `full`, off                              |                                                                                                                             |

The keys belong to the device: presets and share links never carry them.

## Files

In `src/apps/theremin/`:

- `ThereminRuntime.ts`: the whole of it, once per frame. The host calls `render()` after its own
  drawing.
- `RoamingFeed.ts`: what the Roaming app sees, from `RoamingBodyPlugin.java`.
- `CameraFeed.ts`, `HandTracker.ts`, `PersonSegmenter.ts`, `visionFiles.ts`: the camera and
  MediaPipe. `CameraLayer.ts` draws the picture through the person mask.
- `handSpace.ts`, `mapping.ts`, `music.ts`, `ThereminPlayer.ts`: from landmarks to pitch and
  loudness, without drawing or audio, so they have unit tests.
- `ThereminAudio.ts`, `SoundRig.ts`, `ToneVoice.ts`, `RoomReverb.ts`: the sound. The
  [synthesizer](synth.md) builds on it through `thereminStage.ts`.
- `ThereminOverlay.tsx`: the status line with the stop button, and the surface touch plays on.
  `thereminLink.ts` connects them to the runtime.
- `models/`: MediaPipe's hand landmark and selfie segmentation models (Apache-2.0).

## Privacy and offline

Everything runs on the device. No picture is stored or sent. The WebAssembly and the models (about
20 MB) are bundled as hashed assets: the website fetches them the first time the theremin is
switched on and `src/sw.ts` keeps them for offline use; the Android app has them in its bundle.

When the page has been hidden for two seconds without drawing, the camera closes, and it opens again
when you come back.

## Gotchas

- Roaming needs a new APK too. An older one that gets this version as a live update keeps using the
  legacy mode.
- Android needs the `CAMERA` permission from the manifest, so it takes a new APK. An older APK that
  gets this version as a live update can only play by touch.
- Hand tracking and the mask run on the main thread. The mask is renewed at most 16 times a second,
  8 in LOW GRAPHICS MODE.
- To test without a camera, start Chromium with `--use-fake-ui-for-media-stream
--use-fake-device-for-media-stream --use-file-for-fake-video-capture=<file>.mjpeg`.
