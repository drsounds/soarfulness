---
title: Chords
description: Chord progressions for the theremin, and melodies with the fingers.
---

# Chords

Settings group **Chords** (bather), app `chords`. Off by default. With it on, one hand by the
[theremin](theremin.md) plays a whole chord progression and the other hand plays melodies over it.
The notes sound through the [synthesizer](synth.md), which must be switched on under APPS.

## The hand by the rod: chords

A chord sounds while the hand is in the rod's field. The gesture (a pinch, a closed hand or a tilted
hand) goes on to the next chord. So does a tap on the chord's name over the water, and by touch each
new touch near the rod. After six seconds without that hand the progression starts over.

- **Key, scale and type** (`chordsRoot`, `chordsScale`, `chordsFormat`): eight scales, and triads,
  sevenths, ninths, sixths, suspended chords or open fifths. Every chord is built from the scale.
- **Progression** (`chordsProgression`): _fits the hand_ picks the next chord by the usual moves of
  harmony, prefers one that holds the note under the hand, and avoids the latest ones. The others are
  fixed lists, among them I V vi IV, the circle of fifths and the full scale.
- **Theremin voice** (`chordsLead`): the theremin's own tone follows the chord, the scale or its own
  scale, or is silent.

## In time

A clock keeps the beat, counted from the first note (`chordsTempo`, `chordsMeter`). What the hands do
between two beats waits for the next one, and where they are right then decides. The dots beside the
chord's name show the beat, and the next chord's name pulses while it waits.

- `chordsTiming`: a new chord comes on the half beat, the beat (the default) or the bar, or right
  away.
- `chordsMelodyTiming`: the same for the theremin's own note and for the finger melodies. The half
  beat by default.

A touch too short to reach the next beat is still heard on it. After six seconds of silence the next
note is a new first beat.

## The height of the hand

Raising or lowering the hand by the rod moves a note to the nearest harmonic note above or below, up
to two steps each way (`chordsHeight`). Rings on the rod show the steps. _The theremin's note_ (the
default) moves through the notes of the chord, or of the scale the voice follows. _One note of the
chord_ moves the lowest note of the chord above the others, or the highest below them.

## Fingers change the chord

In front of the camera, each finger of the hand by the rod has its own note of the chord, the index
finger the lowest one over the bass (`chordsBends`). Bending a finger moves its note to the nearest
note of the scale that fits the rest and is the step gap away (see below): with a gap of 1, C E G
becomes C F G, C E A or D E G. It goes up, or down when
the hand is in the lower half of the rod, and two places when the hand is at the outermost rings.
Notes that would double another one or lie a semitone from it are passed over. The melody and the
theremin's voice follow the changed chord, and the display shows the change ("E→F").

A closed fist changes nothing, and with the pinch as the gesture the index finger rests while the
hand pinches.

## The other hand: melodies

With `chordsFingers` on (the default) this hand no longer steers the volume, which stays full. Each
bent finger has its own note in the chord. With `chordsRiffs` on it is a type of riff instead, in the
set tempo: the index finger an arpeggio up and down, the middle finger leaps, the ring finger swings
between octaves and the little finger tumbles down. Another finger changes the riff on the way, and
the display names it. Riffs are written as places in the chord (`riffs.ts`), so they use the notes of
the current chord, with the fingers' changes, in the octaves right above where it sounds. A closed fist is a rest. By touch, the height of the second finger
picks the note. The melody follows along when the chord changes.

A humming voice can pick the chords and play melodies too, see [Humming](hum.md).

## Step gap

`chordsGap` keeps the music from standing still. It is the least that notes move: from one note of a
riff to the next, when a finger changes a chord, and for the top note of each new chord, which picks
its inversion. 1 is any step of the scale, 2 (the default) a third, 3 a fourth and 4 a fifth.

The keys belong to the device: presets and share links never carry them.

## How it hooks in

`ChordsRuntime` runs after the theremin and the synthesizer. It reads the hands and the reach from
`thereminStage`, sets `thereminStage.harmony` so that the theremin's voice follows the chord, and
plays its notes through the synthesizer's `KeyBus`. The logic is in plain files without any sound or
screen, tested in `chords.test.ts`: `harmony.ts` (chords and progressions), `BeatClock.ts` (the beat), `fingers.ts` (which
finger is bent), `handGesture.ts` and `ChordPlayer.ts` (when to change chord and note).
