---
title: Humming
description: A humming voice picks the chords, plays melodies in time and in key, and becomes songs.
---

# Humming

Settings group **Humming** (bather), app `hum`. Off by default. The microphone is another way to
steer the [chords](chords.md) of the [theremin](theremin.md): with the hands, or without them. It is
only asked for while humming, chords and the theremin are all on. The sound never leaves the device.

## The voice is a guide

The beat, the key and the progression are the ones set under Chords, and the voice never changes
them.

- Chords change only on their grid (`chordsTiming`), and notes only on theirs
  (`chordsMelodyTiming`). A note hummed between two lines is heard on the next one.
- A chord stays while it holds the hummed note. Otherwise _fits the hand_ goes to the nearest chord
  that holds it. A fixed progression goes on to its next chord, in order, one at a time.
- A gesture of the hand comes before the voice.
- `humRole`: whether the voice picks chords, plays a melody or both.
- `humSnap`: the melody is pulled to the chord, to the scale (the default) or to the nearest note.
- `humInterval`: a second voice, a third to an octave away in the scale. `humOctave`, `humLevel`.

## A hummed phrase becomes a song

The red dot over the water records up to a minute, while the chords rest. Then Spotify's
[Basic Pitch](https://github.com/spotify/basic-pitch) hears the notes, and `compose.ts` fits them to
the music:

1. Notes split by vibrato are joined, and overtones left out. The voice's own tuning is evened out.
2. The notes land on the melody's grid in the set tempo, the first one on the first beat. A hummer
   up to 15 % fast or slow is followed when finding the lines, but the song keeps the set tempo.
3. The phrase is moved to the key (`humKey`), and its notes pulled to the scale. First beats and long
   notes always belong to their chord.
4. _Fits the hand_ finds the chords that carry the melody, on the chords' grid. A fixed progression
   keeps its order with one chord a bar, and is always played to its end.

The song starts on a bar and goes round until it is stopped. Its chords lead the theremin's voice and
the finger melodies. The latest song stays on the device (`aquafulness:hum-song:v1`).

## Microphone

Headphones follow a voice best. Without them (`humHeadphones` off) echo cancellation leaves out what
the speakers play. `humSensitivity` is how soft a voice is still heard. The microphone closes when
the app is out of sight. Android needs `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` from the manifest.

The keys belong to the device: presets and share links never carry them.

## How it hooks in

`HumRuntime` runs after the chords. It reads the key and the grid from `chordsGuest.options`, and
writes what it hears to `chordsGuest.hum` and `chordsGuest.song`, which `ChordPlayer` plays through
the synthesizer's keys. Basic Pitch and TensorFlow.js (Apache-2.0) run in `basicPitchWorker.ts`. The
worker (1.8 MB) and the model (0.9 MB) are fetched with the first phrase and then cached
(`src/sw.ts`), not with the app. `PitchTracker.ts` and `compose.ts` are plain functions, tested in
`hum.test.ts`.
