import { correctPitch, SCALES } from "./music";
import type { InstrumentPose, NoteSet, Vec3 } from "./types";
import type { ThereminTuning } from "./settings";

// How distance becomes sound. Pure functions; lengths in metres at instrument scale 1, measured
// from the middle of the cabinet. x points towards the pitch antenna.

export const PITCH_ANTENNA = { x: 0.19, bottom: 0.035, top: 0.295 };
export const VOLUME_LOOP = { x: -0.265, y: 0.04, radius: 0.065 };
/** Outer width of the whole instrument, for fitting it in the view. */
export const INSTRUMENT_WIDTH = 0.68;

/** Hand this close to the antenna = highest note. */
const PITCH_NEAR = 0.025;
/** Hand this close to the loop = silence. */
const VOLUME_NEAR = 0.035;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** The tuning, or other notes to pull to while chords play. */
export type Tuning = ThereminTuning & { notes?: NoteSet | null };

/** The notes there are to play. */
export function notesOf(tuning: Tuning): NoteSet {
  return (
    tuning.notes ?? {
      root: tuning.thereminRoot,
      steps: SCALES[tuning.thereminScale] ?? SCALES.chromatic,
    }
  );
}

/** Chords pull at least this hard: a note beside them sounds wrong. */
const CHORD_PULL = 0.9;

/** A point in the instrument's own space (scale and left-handed mirroring undone). */
function toLocal(p: Vec3, pose: InstrumentPose, depthInfluence: number): Vec3 {
  return {
    x: ((p.x - pose.x) * (pose.flipped ? -1 : 1)) / pose.scale,
    y: (p.y - pose.y) / pose.scale,
    z: ((p.z - pose.z) * depthInfluence) / pose.scale,
  };
}

/** Distance from a point to the upright pitch antenna. */
export function pitchDistance(p: Vec3, pose: InstrumentPose, depthInfluence: number): number {
  const l = toLocal(p, pose, depthInfluence);
  const above = Math.max(0, l.y - PITCH_ANTENNA.top, PITCH_ANTENNA.bottom - l.y);
  return Math.hypot(l.x - PITCH_ANTENNA.x, l.z, above);
}

/** Distance from a point to the flat volume loop. */
export function volumeDistance(p: Vec3, pose: InstrumentPose, depthInfluence: number): number {
  const l = toLocal(p, pose, depthInfluence);
  const outside = Math.max(0, Math.hypot(l.x - VOLUME_LOOP.x, l.z) - VOLUME_LOOP.radius);
  return Math.hypot(outside, Math.max(0, l.y - VOLUME_LOOP.y));
}

export type PitchReading = {
  /** Fractional MIDI note. */
  note: number;
  /** The same before it was pulled to the scale. */
  raw: number;
  /** 1 inside the pitch field, fading to 0 just outside it. */
  presence: number;
};

/** Closer = higher, evenly spaced in semitones, then pulled to the scale. */
export function readPitch(distance: number, reach: number, tuning: Tuning): PitchReading {
  const low = Math.min(tuning.thereminLow, tuning.thereminHigh);
  const high = Math.max(tuning.thereminLow, tuning.thereminHigh);
  const far = Math.max(PITCH_NEAR + 0.02, reach);
  const u = clamp01((distance - PITCH_NEAR) / (far - PITCH_NEAR));
  const { root, steps } = notesOf(tuning);
  const pull = Math.max(tuning.thereminCorrection, tuning.notes ? CHORD_PULL : 0);
  const raw = high - u * (high - low);
  return {
    note: correctPitch(raw, steps, root, pull),
    raw,
    presence: 1 - clamp01((distance - far) / (far * 0.3)),
  };
}

/** The distance at which `note` is played (for the note guide). */
export function distanceOfNote(note: number, reach: number, tuning: ThereminTuning): number {
  const low = Math.min(tuning.thereminLow, tuning.thereminHigh);
  const high = Math.max(tuning.thereminLow, tuning.thereminHigh);
  const far = Math.max(PITCH_NEAR + 0.02, reach);
  return PITCH_NEAR + ((high - note) / Math.max(1, high - low)) * (far - PITCH_NEAR);
}

/** Touching the loop is silence; the further away, the louder. */
export function readVolume(distance: number, reach: number): number {
  const u = clamp01((distance - VOLUME_NEAR) / Math.max(0.02, reach - VOLUME_NEAR));
  return u ** 1.6;
}
