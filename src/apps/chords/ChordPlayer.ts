import { NOTE_NAMES } from "@/apps/theremin/music";
import { BeatClock } from "./BeatClock";
import {
  bendNotes,
  chordName,
  chordRoot,
  chordSteps,
  melodyNote,
  moveNotes,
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
  /** Beats between the moments where the chord can change; 0 = at any time. */
  chordGrid: number;
  /** The same for the melody and for the note of the pitch hand. */
  melodyGrid: number;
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
  /** How many notes up or down the height of the pitch hand asks for. */
  noteShift: number;
  /** The same for the notes of the chord. */
  chordShift: number;
  /** Bent fingers of the pitch hand: each moves its own note of the chord (see bendNotes). */
  bends: readonly number[];
  /** How far, and which way. */
  bendBy: number;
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

/** Beats between the notes of a riff. */
const RIFF_NOTE = 0.5;

/** The hand counts as playing above the first, until it falls below the second. */
const SOUND = 0.15;
const SILENCE = 0.05;
/** A gesture counts once it has lasted this long, so a shaky frame isn't a chord. */
const STEADY = 0.08;
/** Away this many seconds, the progression starts over from its first chord, and so does the beat. */
const START_OVER = 6;

/**
 * Plays chords with one hand and melodies that fit them with the other, in time: what the hands do
 * between two lines of the grid takes effect on the next one. No drawing, no audio.
 */
export class ChordPlayer {
  degree = 0;
  /** The pitch hand as it was on the last line of the grid; null while it doesn't play. */
  lead: { note: number; shift: number } | null = null;
  /** The next chord is asked for and waits for its time. */
  waiting = false;
  private readonly clock = new BeatClock();
  private at = 0;
  private recent: number[] = [];

  private chord: number[] = [];
  private voicing: number[] = [];
  private voiced = "";
  private chordShift = 0;
  private bends: readonly number[] = [];
  private bendBy = 1;
  /** Notes the fingers have moved: from, to. */
  private moved: [number, number][] = [];
  /** Whether the pitch hand plays now, whether it began since the last line, and what is heard. */
  private live = false;
  private struck = false;
  private sounding = false;
  private played = false;

  private melody: number | null = null;
  /** The finger as last seen, the latest one bent since the last line, and the one heard. */
  private shownFinger: number | null = null;
  private bent: number | null = null;
  private finger: number | null = null;
  /** The beat the riff counts from. */
  private riffFrom = 0;

  private hadHand = false;
  /** The gesture as last seen, and since when. */
  private shown: boolean | null = null;
  private shownAt = 0;
  /** The gesture must be let go before it counts again. */
  private armed = false;
  private handSeen = 0;
  private lastSeen = 0;
  private handNote: number | null = null;

  constructor(private readonly notes: Notes) {}

  frame(input: ChordInput, o: Readonly<ChordOptions>) {
    this.clock.tick(input.time, o.tempo);
    this.readPitchHand(input);
    this.readFinger(input.finger);
    this.keepClock(input);

    if (this.clock.opens(o.chordGrid)) this.changeChord(input, o);
    if (this.clock.opens(o.melodyGrid)) this.changeMelody(input, o);
    this.playChord(o);
    if (!this.live) this.lead = null;
    this.playMelody(o);
  }

  /** The chord as root and steps in semitones, for others to play along with. */
  harmony(o: Readonly<ChordOptions>): { root: number; steps: number[] } {
    const root = chordRoot(this.degree, o);
    if (this.moved.length === 0) return { root, steps: chordSteps(this.degree, o, o.format) };
    return { root, steps: [...new Set(this.chord.map((n) => (n - root + 120) % 12))] };
  }

  /** Name of the chord, and of the one the gesture would bring. */
  names(o: Readonly<ChordOptions>): { now: string; next: string } {
    return {
      now: chordName(this.degree, o, o.format),
      next: chordName(this.following(o), o, o.format),
    };
  }

  /** What the fingers have changed in the chord, as "E→F". */
  changes(): string {
    return this.moved.map((pair) => pair.map((n) => NOTE_NAMES[n % 12]).join("→")).join(" ");
  }

  /** The beat of the bar, from 0; null before the first note. */
  beatOf(meter: number): number | null {
    return this.clock.beat === null ? null : Math.floor(this.clock.beat) % meter;
  }

  /** Asks for the next chord. */
  advance() {
    this.waiting = true;
  }

  /** Lets go of every note. */
  silence() {
    for (const n of this.chord) this.notes.off(n, "chord");
    this.chord = [];
    this.moved = [];
    this.bends = [];
    this.voiced = "";
    this.sing(null, 0);
    this.live = this.struck = this.sounding = false;
    this.waiting = this.hadHand = this.armed = false;
    this.shownFinger = this.bent = this.finger = this.shown = this.lead = null;
    this.clock.stop();
  }

  private startOver() {
    this.at = 0;
    this.degree = 0;
    this.recent = [];
    this.voicing = [];
    this.played = this.waiting = false;
  }

  private following(o: Readonly<ChordOptions>): number {
    const fixed = PROGRESSIONS[o.progression];
    return fixed
      ? fixed[(this.at + 1) % fixed.length]
      : nextFitting(this.degree, o, o.format, this.handNote, this.recent);
  }

  private readPitchHand({ time, note, gesture, touch, reach }: ChordInput) {
    const hand = gesture !== null;
    if (hand) {
      if (time - this.handSeen > START_OVER) this.startOver();
      this.handSeen = time;
    }
    if (gesture !== this.shown) {
      this.shown = gesture;
      this.shownAt = time;
    }
    const steady = time - this.shownAt >= STEADY;
    if (hand && (touch ? !this.hadHand && this.played : steady && gesture && this.armed))
      this.advance();
    if (!hand) this.armed = false;
    else if (steady) this.armed = !gesture;
    this.hadHand = hand;

    const live = hand && reach > (this.live ? SILENCE : SOUND);
    if (live && !this.live) this.struck = true;
    this.live = live;
    if (live) this.played = true;
    this.handNote = live ? note : null;
  }

  private readFinger(finger: number | null) {
    if (finger !== this.shownFinger && finger !== null) this.bent = finger;
    this.shownFinger = finger;
  }

  /** The first note is the first beat, and the beat goes on through short breaks. */
  private keepClock({ time }: ChordInput) {
    if (this.live || this.shownFinger !== null) {
      this.lastSeen = time;
      if (this.clock.beat === null) this.clock.start();
    } else if (time - this.lastSeen > START_OVER) this.clock.stop();
  }

  private changeChord({ chordShift }: ChordInput, o: Readonly<ChordOptions>) {
    if (this.waiting) {
      const to = this.following(o);
      this.recent = [this.degree, ...this.recent].slice(0, 3);
      this.degree = to;
      this.at++;
      this.waiting = false;
    }
    // A touch between two lines is heard on the next one, also when it is over by then.
    this.sounding = this.live || this.struck;
    this.struck = false;
    if (this.live) this.chordShift = chordShift;
  }

  private playChord(o: Readonly<ChordOptions>) {
    const fixed = PROGRESSIONS[o.progression];
    if (fixed) this.degree = fixed[this.at % fixed.length];
    const root = chordRoot(this.degree, o);
    const steps = chordSteps(this.degree, o, o.format);
    const shape = [root, steps, o.root, o.scale, this.chordShift, this.bends, this.bendBy];
    const wanted = this.sounding && o.chordLevel > 0 ? JSON.stringify(shape) : "";
    if (wanted === this.voiced) return;
    this.voiced = wanted;
    if (wanted) this.voicing = voiceChord(root, steps, this.voicing);
    const plain = wanted ? moveNotes(this.voicing, this.chordShift) : [];
    const next = bendNotes(plain, this.bends, this.bendBy, o);
    this.moved = plain.flatMap((n, i): [number, number][] => (n === next[i] ? [] : [[n, next[i]]]));
    // Notes the chords share keep sounding.
    for (const n of this.chord) if (!next.includes(n)) this.notes.off(n, "chord");
    for (const n of next) if (!this.chord.includes(n)) this.notes.on(n, o.chordLevel, "chord");
    this.chord = next;
  }

  private changeMelody(input: ChordInput, o: Readonly<ChordOptions>) {
    if (this.live) {
      this.lead = { note: input.note, shift: input.noteShift };
      this.bends = [...input.bends].sort();
      this.bendBy = input.bendBy;
    }
    const finger = this.shownFinger ?? this.bent;
    if (finger !== this.finger || this.bent !== null) {
      this.finger = finger;
      const beat = this.clock.beat ?? 0;
      // On a grid the riff keeps to it, however late the frame came.
      this.riffFrom = o.melodyGrid > 0 ? Math.floor(beat / RIFF_NOTE) * RIFF_NOTE : beat;
      // The same note again has to be let go first to be heard.
      this.sing(null, 0);
    }
    this.bent = null;
  }

  private playMelody(o: Readonly<ChordOptions>) {
    if (this.finger === null) return this.sing(null, 0);
    const riff = RIFFS[this.finger];
    const beats = (this.clock.beat ?? 0) - this.riffFrom;
    const step = o.riffs ? Math.max(0, Math.floor(beats / RIFF_NOTE)) : 0;
    const note = melodyNote(this.degree, riff[step % riff.length], o);
    // Where a finger has moved this note of the chord, the melody goes along.
    const moved = this.moved.find(([from]) => (note - from) % 12 === 0);
    this.sing(moved ? note + moved[1] - moved[0] : note, o.melodyLevel);
  }

  private sing(note: number | null, level: number) {
    if (level <= 0) note = null;
    if (note === this.melody) return;
    if (this.melody !== null) this.notes.off(this.melody, "melody");
    if (note !== null) this.notes.on(note, level, "melody");
    this.melody = note;
  }
}
