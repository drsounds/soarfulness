import { stepInScale } from "@/apps/theremin/music";
import type { BodyLead, NoteSet } from "@/apps/theremin/types";
import type { BodyReading } from "./BodyReader";

export type BodyOptions = {
  /** 0..1: how small a movement is heard. */
  sensitivity: number;
  /** 0..1: how loud a still body is. */
  still: number;
  /** Turning away softens the sound. */
  turn: boolean;
  /** Sitting and lying play an octave lower. */
  posture: boolean;
};

/** Seconds for the sound to grow with a movement, and to die away after it. */
const GROW = 0.12;
const FADE = 1.1;
/** Without a body for this long, the sound goes. */
const LOST = 0.4;
/** Seconds a foot's note is held. */
const STEP_NOTE = 0.3;
/** So many seconds without a step, and the walk starts over from the root. */
const NEW_WALK = 3;
/** The order a walk goes through the notes of the chord or the scale. */
const WALK = [0, 2, 1, 3, 2, 1];
/** Walked instead of a scale with every semitone in it, which is no tune. */
const TRIAD = [0, 4, 7];
/** The root of a walk is the one in the octave from C3. */
const BASS = 48;

/** Turns what a body does into what the theremin plays, and steps into notes. */
export class BodyVoice {
  /** The note of the foot that is down. */
  foot: number | null = null;
  private volume = 0;
  private height = 0.3;
  private shift = 0;
  private muffled = 0;
  private lastSeen = -Infinity;
  private lastStep = -Infinity;
  private walked = 0;

  /** `reading` is the newest one there is, or null when no body is seen. */
  lead(reading: BodyReading | null, time: number, dt: number, o: Readonly<BodyOptions>): BodyLead {
    if (reading) {
      this.lastSeen = time;
      this.height = reading.height;
      this.shift = o.posture && ["sitting", "lying"].includes(reading.posture) ? -12 : 0;
      this.muffled = o.turn ? reading.away : 0;
    }
    let loud = this.volume;
    if (reading) {
      const moved = 1 - Math.exp(-(reading.speed / 1.5) * 2 ** (o.sensitivity * 4 - 2));
      loud = o.still + (1 - o.still) * moved;
    } else if (time - this.lastSeen > LOST) loud = 0;
    this.volume += (loud - this.volume) * (1 - Math.exp(-dt / (loud > this.volume ? GROW : FADE)));
    if (this.volume < 1e-3) this.volume = 0;
    return {
      height: this.height,
      volume: this.volume,
      shift: this.shift,
      muffled: this.muffled,
    };
  }

  /** A foot came down: the next note of the walk. */
  step(time: number, { root, steps }: NoteSet): number {
    if (time - this.lastStep > NEW_WALK) this.walked = 0;
    this.lastStep = time;
    const low = BASS + (((root % 12) + 12) % 12);
    const tones = steps.length > 7 ? TRIAD : steps;
    this.foot = stepInScale(low, tones, root, WALK[this.walked++ % WALK.length]);
    return this.foot;
  }

  /** Whether the foot's note has been held long enough. */
  lifts(time: number): boolean {
    return this.foot !== null && time - this.lastStep > STEP_NOTE;
  }
}
