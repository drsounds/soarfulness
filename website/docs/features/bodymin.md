---
title: Bodymin
description: Play the theremin with the whole body while you clean, walk, sit or turn.
---

# Bodymin

Settings group **Bodymin** (bather), app `bodymin`. Off by default. With it on, the whole body plays
the [theremin](theremin.md) instead of the hands: prop the device up and step back until all of you
is in the picture. The theremin must be on, with a camera.

## What plays what

| Movement                               | Sound                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| Height of the hand that moves the most | The note, from the theremin's lowest (at the floor) to its highest (stretched) |
| How much the body moves                | The volume. It grows at once and dies away in about a second                   |
| Steps                                  | A note each, walking through the chord or the scale, or the next chord         |
| Sitting or lying down                  | An octave lower                                                                |
| Turning away from the camera           | A darker sound                                                                 |

With both hands hidden, as with the back turned, the note stays where it was. The notes follow the
theremin's scale, or the [chords](chords.md) while they are on. Steps sound through the
[synthesizer](synth.md).

While the body plays, hand tracking rests and the instrument is hidden. A finger on the water still
plays, if the theremin's touch is on.

## Steps and movements

While the [Roaming app watches](theremin.md#who-watches-your-hands), it reads the body itself, and
its steps and movements (its `MOTION` events) can play without a picture, for example with the phone
in a pocket. `bodyminInput` picks what plays: the body in the camera (`body`), steps and movements
(`movement`), or the body when it is seen and movements otherwise (`auto`).

| Roaming notices               | Sound                                                  |
| ----------------------------- | ------------------------------------------------------ |
| A step                        | Plays what STEPS PLAY says: a note, or the next chord  |
| Pace of walking or running    | Faster is louder and higher                            |
| Leaning, or tilting the phone | Left bends the note down, right up, also while walking |
| One arm or both up, a jump    | High notes                                             |
| Both hands down, a squat      | Low notes                                              |
| Standing still                | VOLUME WHEN STILL, on the last note                    |

## Settings

| Key                  | UI label (en)            | Default |                                                                                                 |
| -------------------- | ------------------------ | ------- | ----------------------------------------------------------------------------------------------- |
| `bodyminOn`          | PLAY WITH THE WHOLE BODY | off     |                                                                                                 |
| `bodyminInput`       | PLAY WITH                | `auto`  | `auto`, `body` or `movement`. Only shown while Roaming watches.                                 |
| `bodyminSensitivity` | MOVEMENT SENSITIVITY     | 0.5     | How small a movement is heard.                                                                  |
| `bodyminStill`       | VOLUME WHEN STILL        | 0.2     | 0 makes a still body silent.                                                                    |
| `bodyminSteps`       | STEPS PLAY               | `note`  | `note`, `chord` (the next chord, on its beat; notes until the chords are switched on) or `off`. |
| `bodyminStepLevel`   | STEP LEVEL               | 0.6     |                                                                                                 |
| `bodyminPosture`     | SITTING PLAYS LOWER      | on      |                                                                                                 |
| `bodyminTurn`        | TURNING AWAY SOFTENS     | on      |                                                                                                 |
| `bodyminFigure`      | GLOWING BODY             | on      | Draws the tracked body as light.                                                                |

The keys belong to the device: presets and share links never carry them.

## Files

In `src/apps/bodymin/`:

- `BodyminRuntime.ts`: looks at the theremin's camera picture (`thereminStage.view`) and tells the
  theremin what to play (`thereminStage.body`).
- `BodyReader.ts`: from pose landmarks to hand height, speed, posture, turn and steps. Everything is
  measured in torso lengths, so the distance to the camera doesn't matter. `BodyVoice.ts` turns that
  into pitch, volume and foot notes. Neither draws or makes sound, so they have unit tests. Both are
  shared with [Thereminen](https://github.com/drsounds/thereminen), apart from their imports.
- `MovementReader.ts`: from Roaming's steps and movements to the same reading as `BodyReader.ts`.
  Shared with Thereminen too.
- `PoseTracker.ts`, `models/`: MediaPipe's pose landmark model, the lite one (Apache-2.0, 5.5 MB),
  bundled and run on the device like the hand model.
- `BodyMesh.ts`: the glowing body.

## Gotchas

- One person at a time: with more in the picture the model picks one.
- Posture and steps need hips, knees and ankles in the picture. Without the legs, hands and movement
  still play, and the status line asks you to step back.
- REMOVE BACKGROUND uses a selfie model made for people close to the camera. While the body plays,
  the model only gets the square around it (`thereminStage.bodyBox`), or it would miss people
  standing back.
