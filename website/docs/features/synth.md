---
title: Synthesizer
description: Grains, samples, effects, gestures and piano keys for the theremin.
---

# Synthesizer

Settings group **Synthesizer** (bather), app `synth`. It turns the [theremin](theremin.md) into a full
synthesizer, with the engines from [Thereminen](https://github.com/drsounds/thereminen). It sounds
while the theremin is on. Switched off under APPS, the theremin is back to its plain voice.

Volume, waveform, brightness and the amounts of vibrato and reverb stay in the theremin's settings.

## Settings

| Section          | Keys                                                                                            | What it does                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| TONE             | `synthToneLevel`, `synthResonance`, `synthDrive`, `synthDetune`, `synthSub`, `synthVibratoRate` | The oscillators.                                                                                                                    |
| GRAINS           | `synthGrain*`                                                                                   | Plays a sample as a cloud of tiny overlapping pieces, in tune with the hand. On by default (0.45) with the built-in choir.          |
| SAMPLES          |                                                                                                 | The user's own sounds, up to 30 seconds each. The root note is guessed (`detectPitch.ts`) and can be adjusted.                      |
| EQUALIZER        | `synthEq*`                                                                                      | A low cut and five bands. Flat by default.                                                                                          |
| IMPULSE RESPONSE | `synthIr*`                                                                                      | Convolution with shaped noise or any sample. Out of the chain at mix 0 (the default), because it is the costly effect.              |
| ROOM             | `synthRoom*`                                                                                    | Shapes the theremin's reverb.                                                                                                       |
| GESTURES         | `synthPinchVolume`, `synthPinchPitch`, `synthTiltPitch`, `synthGestureAmount`                   | What pinching and tilting steer. By default, pinching the volume hand opens the brightness.                                         |
| KEYS             | `synthKeys*`                                                                                    | Piano keys on the screen and on a computer keyboard (A to ; and the row above). Off by default, as they lie over the lower buttons. |

The keys belong to the device: presets and share links never carry them. Uploaded sounds are kept in
IndexedDB (`aquafulness-synth-samples`) and never sent anywhere.

## How it hooks in

`ThereminRuntime` publishes its mixing desk (`SoundRig`), pitch, loudness and hands in
`thereminStage` every frame. `SynthRuntime` depends on the theremin, so it runs right after it:

- it sets `rig.shape` for the parts of the tone and the room that the theremin has no dials for,
- it adds the equalizer and the impulse response with `rig.addEffect()`,
- `GrainCloud` plays into `rig.sources`, and `KeyVoices` into `rig.toneBus`.

Key presses go through `KeyBus`, whether they come from `ScreenKeys.tsx`, `ComputerKeys.ts` or the [chords](chords.md).
