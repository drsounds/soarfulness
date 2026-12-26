import {
  chordName,
  chordRoot,
  chordSteps,
  melodyNote,
  nextFitting,
  PROGRESSIONS,
  voiceChord,
  type ChordFormatId,
  type Key,
  type ProgressionId,
} from "./harmony";

export type ChordOptions = Key & {
  format: ChordFormatId;
  progression: ProgressionId;
  /** A held finger goes on with its riff; otherwise it holds its note. */
  riffs: boolean;
  /** Beats per minute; riffs play two notes a beat. */
  tempo: number;
  /** 0..1 */
  chordLevel: number;
  melodyLevel: number;
};

export type ChordInput = {
  /** Seconds. */
  time: number;
  /** How much the pitch hand sounds, 0..1. */
  reach: number;
  /** The note (MIDI) the pitch hand is at. */
  note: number;
  /** Whether the pitch hand makes the gesture; null without a hand. */
  gesture: boolean | null;
  /** The pitch hand is a finger on the screen: every new touch is a new chord. */
  touch: boolean;
  /** Finger of the melody hand that plays, 0..3. */
  finger: number | null;
};

/** What it plays on: see KeyBus. */
export type Notes = {
  on(note: number, velocity: number, source: "chord" | "melody"): void;
  off(note: number, source: "chord" | "melody"): void;
};

/**
 * What each finger plays, in scale steps above the chord's root. The first note is the finger's
 * own: root, third, fifth, octave.
 */
const RIFFS: readonly (readonly number[])[] = [
  [0, 2, 4, 7, 4, 2],
  [2, 4, 2, 1, 0, 1],
  [4, 5, 4, 2, 1, 0],
  [7, 6, 4, 5, 4, 2],
];

/** The hand counts as playing above the first, until it falls below the second. */
const SOUND = 0.15;
const SILENCE = 0.05;
/** A gesture counts once it has lasted this long, so a shaky frame isn't a chord. */
const STEADY = 0.08;
/** Away this many seconds, the progression starts over from its first chord. */
const START_OVER = 6;

/** Plays chords with one hand and melodies that fit them with the other. No drawing, no audio. */
export class ChordPlayer {
  degree = 0;
  private at = 0;
  private recent: number[] = [];
  private chord: number[] = [];
  private voicing: number[] = [];
  private voiced = "";
  private melody: number | null = null;
  private finger: number | null = null;
  private step = 0;
  private stepAt = 0;
  private sounding = false;
  private played = false;
  private hadHand = false;
  /** The gesture as last seen, and since when. */
  private shown: boolean | null = null;
  private shownAt = 0;
  /** The gesture must be let go before it counts again. */
  private armed = false;
  private seen = 0;
  private handNote: number | null = null;

  constructor(private readonly notes: Notes) {}

  frame(input: ChordInput, o: Readonly<ChordOptions>) {
    this.follow(input, o);
    this.playChord(input.reach, o);
    this.playMelody(input, o);
  }

  /** The chord as root and steps in semitones, for others to play along with. */
  harmony(o: Readonly<ChordOptions>): { root: number; steps: number[] } {
    return { root: chordRoot(this.degree, o), steps: chordSteps(this.degree, o, o.format) };
  }

  /** Name of the chord, and of the one the gesture would bring. */
  names(o: Readonly<ChordOptions>): { now: string; next: string } {
    return {
      now: chordName(this.degree, o, o.format),
      next: chordName(this.following(o), o, o.format),
    };
  }

  advance(o: Readonly<ChordOptions>) {
    const to = this.following(o);
    this.recent = [this.degree, ...this.recent].slice(0, 3);
    this.degree = to;
    this.at++;
  }

  /** Lets go of every note. */
  silence() {
    for (const n of this.chord) this.notes.off(n, "chord");
    this.chord = [];
    this.voiced = "";
    this.sounding = false;
    this.sing(null, 0);
    this.finger = null;
    this.hadHand = this.armed = false;
    this.shown = null;
  }

  startOver() {
    this.at = 0;
    this.recent = [];
    this.voicing = [];
    this.played = false;
  }

  private following(o: Readonly<ChordOptions>): number {
    const fixed = PROGRESSIONS[o.progression];
    return fixed
      ? fixed[(this.at + 1) % fixed.length]
      : nextFitting(this.degree, o, o.format, this.handNote, this.recent);
  }

  private follow({ time, note, gesture, touch, reach }: ChordInput, o: Readonly<ChordOptions>) {
    const hand = gesture !== null;
    this.handNote = hand && reach > SILENCE ? note : null;
    if (hand) {
      if (time - this.seen > START_OVER) this.startOver();
      this.seen = time;
    }
    const fixed = PROGRESSIONS[o.progression];
    if (fixed) this.degree = fixed[this.at % fixed.length];
    else if (!this.played) this.degree = 0;

    if (gesture !== this.shown) {
      this.shown = gesture;
      this.shownAt = time;
    }
    const steady = time - this.shownAt >= STEADY;
    const starts = touch ? !this.hadHand && this.played : steady && gesture && this.armed;
    if (hand && starts) this.advance(o);
    if (!hand) this.armed = false;
    else if (steady) this.armed = !gesture;
    this.hadHand = hand;
    if (hand && reach > SOUND) this.played = true;
  }

  private playChord(reach: number, o: Readonly<ChordOptions>) {
    this.sounding = reach > (this.sounding ? SILENCE : SOUND);
    const { root, steps } = this.harmony(o);
    const wanted = this.sounding && o.chordLevel > 0 ? `${root}:${steps.join()}` : "";
    if (wanted === this.voiced) return;
    this.voiced = wanted;
    const next = wanted ? voiceChord(root, steps, this.voicing) : [];
    if (wanted) this.voicing = next;
    // Notes the chords share keep sounding.
    for (const n of this.chord) if (!next.includes(n)) this.notes.off(n, "chord");
    for (const n of next) if (!this.chord.includes(n)) this.notes.on(n, o.chordLevel, "chord");
    this.chord = next;
  }

  private playMelody({ time, finger }: ChordInput, o: Readonly<ChordOptions>) {
    if (finger !== this.finger) {
      this.finger = finger;
      this.step = 0;
      this.stepAt = time;
      // The same note again has to be let go first to be heard.
      this.sing(null, 0);
    } else if (finger !== null && o.riffs) {
      const length = 30 / Math.max(20, o.tempo);
      // After a hitch the riff goes on from here instead of catching up in a burst.
      if (time - this.stepAt > length * 2) this.stepAt = time - length;
      if (time - this.stepAt >= length) {
        this.step++;
        this.stepAt += length;
      }
    }
    if (finger === null) return this.sing(null, 0);
    const riff = RIFFS[finger];
    this.sing(melodyNote(this.degree, riff[this.step % riff.length], o), o.melodyLevel);
  }

  private sing(note: number | null, level: number) {
    if (level <= 0) note = null;
    if (note === this.melody) return;
    if (this.melody !== null) this.notes.off(this.melody, "melody");
    if (note !== null) this.notes.on(note, level, "melody");
    this.melody = note;
  }
}
