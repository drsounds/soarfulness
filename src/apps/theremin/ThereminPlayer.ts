import { palmPoint, pitchPoint } from "./handSpace";
import {
  noteAtHeight,
  pitchDistance,
  readPitch,
  readVolume,
  tuneNote,
  volumeDistance,
} from "./mapping";
import { hzToMidi, midiToHz } from "./music";
import type { ThereminSettings } from "./settings";
import type { BodyLead, Hand, Harmony, InstrumentPose } from "./types";

/** How much moving towards and away from the camera counts. Depth is what the camera knows least. */
const DEPTH_INFLUENCE = 0.35;
/** Height over the loop where the volume is full, metres (at full size). */
const VOLUME_REACH = 0.16;
/** Seconds for the loudness to follow the hand; soft enough to never click or startle. */
const SWELL = 0.07;

/** Turns hands near the antennas, or a whole body, into pitch and loudness. No drawing, no audio. */
export class ThereminPlayer {
  /** Glide included. */
  hz = 220;
  /** 0..1 */
  gain = 0;
  /** What `gain` would head for if the voice was never silenced, 0..1. */
  reach = 0;
  /** The note (MIDI) the pitch hand is at, before it is pulled to a scale. */
  handNote = 60;
  private heldVolume = 1;

  play(
    pitchHand: Hand | undefined,
    volumeHand: Hand | undefined,
    pose: InstrumentPose,
    s: Readonly<ThereminSettings>,
    dt: number,
    harmony: Harmony | null = null,
    /** Plays when there is no pitch hand. */
    body: BodyLead | null = null,
  ) {
    let volume: number;
    if (harmony?.fullVolume) {
      volume = 1;
    } else if (volumeHand) {
      const d = volumeDistance(palmPoint(volumeHand), pose, DEPTH_INFLUENCE);
      volume = this.heldVolume = readVolume(d, VOLUME_REACH);
    } else {
      volume = { full: 1, hold: this.heldVolume, silent: 0 }[s.thereminLoneHand] ?? 1;
    }

    const tuning = { ...s, notes: harmony?.notes };
    let target = 0;
    if (pitchHand) {
      const d = pitchDistance(pitchPoint(pitchHand), pose, DEPTH_INFLUENCE);
      const reading = readPitch(d, s.thereminReach / 100, tuning);
      this.handNote = reading.raw;
      const sounding = !s.thereminPinch || pitchHand.pinch > 0.75;
      target = sounding ? volume * reading.presence : 0;
    } else if (body) {
      this.handNote = noteAtHeight(body.height, tuning) + body.shift;
      target = body.volume;
    }
    if (pitchHand || body) {
      // Out of silence a note starts where the hand is, instead of sliding there.
      const tau = s.thereminGlide / 1000;
      const follow = this.gain < 0.01 || tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
      const from = hzToMidi(this.hz);
      const to = tuneNote(harmony?.handNote ?? this.handNote, tuning, harmony?.shift);
      this.hz = midiToHz(from + (to - from) * follow);
    }
    this.reach = target;
    if (harmony?.leadSilent) target = 0;
    this.gain += (target - this.gain) * (1 - Math.exp(-dt / SWELL));
    if (this.gain < 1e-4) this.gain = 0;
  }

  silence() {
    this.gain = this.reach = 0;
    this.heldVolume = 1;
  }
}
