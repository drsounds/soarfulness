import { NOTE_NAMES, nearestScaleNote } from "@/apps/theremin/music";
import { BeatClock } from "./BeatClock";
import {
  bendNotes,
  chordName,
  chordRoot,
  CHORD_SCALES,
  chordSteps,
  chordShape,
  chordWith,
  holdsPitch,
  melodyRoot,
  moveNotes,
  nextFitting,
  PROGRESSIONS,
  voiceChord,
  type ChordFormatId,
  type Key,
  type ProgressionId,
} from "./harmony";
import { HumVoice } from "./HumVoice";
import { fingerNote, RIFFS, riffNotes, type RiffId } from "./riffs";
import { indexAt, type Song } from "./song";
import { SongVoice } from "./SongVoice";

export type ChordOptions = Key & {
  format: ChordFormatId;
  progression: ProgressionId;
  /** A held finger goes on with its riff; otherwise it holds its note. */
  riffs: boolean;
  /** The fewest steps of the scale between notes in a row, 1..4: see gapSemitones. */
  gap: number;
  /** Beats per minute; riffs play two notes a beat. */
  tempo: number;
  /** Beats in a bar. */
  meter: number;
  /** Beats between the moments where the chord can change; 0 = at any time. */
  chordGrid: number;
  /** The same for the melody and for the note of the pitch hand. */
  melodyGrid: number;
  /** 0..1 */
  chordLevel: number;
  melodyLevel: number;
};

/** What a humming voice does, and how it is played. */
export type HumInput = {
  /** The hummed note (MIDI, with its fraction); null in silence. */
  note: number | null;
  /** It picks chords that hold its note. */
  chords: boolean;
  /** It is played as a melody. */
  melody: boolean;
  snap: "chord" | "scale" | "off";
  /** Steps of the scale to a second voice; 0 for none. */
  interval: number;
  octave: number;
  /** 0..1 */
  level: number;
  /** A phrase is being taken down: the beat starts over with its first note. */
  recording: boolean;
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
  /** Null without a microphone. */
  hum: HumInput | null;
  /** A song to play, with the humming's voice; a new one begins on the next bar. */
  song: Song | null;
};

export type NoteSource = "chord" | "melody" | "hum" | "song";

/** What it plays on: see KeyBus. */
export type Notes = {
  on(note: number, velocity: number, source: NoteSource): void;
  off(note: number, source: NoteSource): void;
};

/** Beats between the notes of a riff. */
const RIFF_NOTE = 0.5;

/** The hand counts as playing above the first, until it falls below the second. */
const SOUND = 0.15;
const SILENCE = 0.05;
/** A gesture counts once it has lasted this long, so a shaky frame isn't a chord. */
const STEADY = 0.08;
/** Away this many seconds, the progression starts over from its first chord, and so does the beat. */
const START_OVER = 6;
/** Chords ring on while the voice takes a breath this short. */
const BREATH = 0.4;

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
  /** The chord as the hands have made it, whether it sounds or not. */
  private shape: number[] = [];
  /** The same without what single fingers do. */
  private plain: number[] = [];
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

  private readonly humVoice: HumVoice;
  private humAt = -Infinity;
  private recording = false;
  private readonly songVoice: SongVoice;
  private song: Song | null = null;
  /** The beat the song began on. */
  private songFrom = 0;

  constructor(private readonly notes: Notes) {
    this.humVoice = new HumVoice(notes);
    this.songVoice = new SongVoice(notes);
  }

  frame(input: ChordInput, o: Readonly<ChordOptions>) {
    const { hum } = input;
    if (hum?.recording && !this.recording) this.silence();
    this.recording = !!hum?.recording;
    this.clock.tick(input.time, o.tempo);
    if (hum && hum.note !== null) this.humAt = input.time;
    this.readPitchHand(input);
    this.readFinger(input.finger);
    this.keepClock(input);

    const songBeat = this.followSong(hum ? input.song : null, o);

    // A gesture is a clearer wish than the voice.
    const { waiting } = this;
    if (this.clock.opens(o.chordGrid)) this.changeChord(input, o);
    if (this.song && songBeat !== null) {
      this.degree = this.song.chords[Math.max(0, indexAt(this.song.chords, songBeat))].degree;
      this.sounding = true;
      this.waiting = false;
    } else if (hum && !waiting) this.followHum(hum, o);
    if (this.clock.opens(o.melodyGrid)) this.changeMelody(input, o);
    this.playChord(o);
    if (!this.live) this.lead = null;
    this.playMelody(o);

    const scale = { root: o.root, steps: CHORD_SCALES[o.scale] };
    if (hum) {
      this.humVoice.frame(hum, this.clock.opens(o.melodyGrid), this.harmony(o), scale);
    } else this.humVoice.release();
    if (hum && this.song && songBeat !== null)
      this.songVoice.frame(this.song, songBeat, hum, o, scale);
    else this.songVoice.release();
  }

  /** The chord as root and steps in semitones, for others to play along with. */
  harmony(o: Readonly<ChordOptions>): { root: number; steps: number[] } {
    const root = chordRoot(this.degree, o);
    if (this.moved.length === 0) return { root, steps: chordSteps(this.degree, o, o.format) };
    return { root, steps: [...new Set(this.shape.map((n) => (n - root + 120) % 12))] };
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

  /** The type of riff that plays, if any. */
  riff(o: Readonly<ChordOptions>): RiffId | null {
    return o.riffs && this.finger !== null ? RIFFS[this.finger] : null;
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
    this.sing(null, 0);
    this.live = this.struck = this.sounding = false;
    this.waiting = this.hadHand = this.armed = false;
    this.shownFinger = this.bent = this.finger = this.shown = this.lead = null;
    this.humVoice.release();
    this.humAt = -Infinity;
    this.songVoice.release();
    this.song = null;
    this.clock.stop();
  }

  private startOver() {
    this.at = 0;
    this.degree = 0;
    this.recent = [];
    this.voicing = [];
    this.voiced = "";
    this.played = this.waiting = false;
  }

  private following(o: Readonly<ChordOptions>): number {
    const fixed = PROGRESSIONS[o.progression];
    return fixed
      ? fixed[(this.at + 1) % fixed.length]
      : nextFitting(this.degree, o, o.format, this.handNote, this.recent);
  }

  private readPitchHand({ time, note, gesture, touch, reach, hum }: ChordInput) {
    const hand = gesture !== null;
    if (hand || this.humAt === time) {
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
    // The gesture goes to a chord that fits the voice, or else the hand.
    this.handNote = (hum?.chords ? hum.note : null) ?? (live ? note : null);
  }

  private readFinger(finger: number | null) {
    if (finger !== this.shownFinger && finger !== null) this.bent = finger;
    this.shownFinger = finger;
  }

  /** The first note is the first beat, and the beat goes on through short breaks. */
  private keepClock({ time, song }: ChordInput) {
    if (this.live || this.shownFinger !== null || this.humAt === time || song) {
      this.lastSeen = time;
      if (this.clock.beat === null) this.clock.start();
    } else if (time - this.lastSeen > START_OVER) this.clock.stop();
  }

  /** Where in the song it is, in beats; null while there is none or it waits for its bar. */
  private followSong(song: Song | null, o: Readonly<ChordOptions>): number | null {
    if (song !== this.song) {
      this.song = song;
      this.songVoice.release();
      if (this.clock.beat === null) this.clock.start();
      this.songFrom = Math.ceil((this.clock.beat ?? 0) / o.meter) * o.meter;
    }
    if (!song || this.clock.beat === null) return null;
    const beat = this.clock.beat - this.songFrom;
    return beat < 0 ? null : beat % song.beats;
  }

  /**
   * Lets the hummed note guide the chords, always on the grid. A chord stays while it holds the note;
   * a fixed progression then goes on to its next chord, never past it.
   */
  private followHum({ chords, note }: HumInput, o: Readonly<ChordOptions>) {
    // Without a grid it is still on the beat, or a sliding voice would run through chord after chord.
    if (!chords || note === null || !this.clock.opens(o.chordGrid || 1)) return;
    const pitch = nearestScaleNote(note, CHORD_SCALES[o.scale], o.root) % 12;
    if (holdsPitch(this.degree, o, o.format, pitch)) return;
    if (!PROGRESSIONS[o.progression])
      this.goTo(chordWith(pitch, this.degree, o, o.format, this.recent));
    // It begins with its first chord, whatever the first note is.
    else if (this.clock.beat !== 0) this.goTo(this.following(o));
  }

  private goTo(degree: number) {
    this.recent = [this.degree, ...this.recent].slice(0, 3);
    this.degree = degree;
    this.at++;
  }

  private changeChord({ chordShift, hum, time }: ChordInput, o: Readonly<ChordOptions>) {
    if (this.waiting) {
      this.goTo(this.following(o));
      this.waiting = false;
    }
    // A touch between two lines is heard on the next one, also when it is over by then.
    const humming = !!hum?.chords && time - this.humAt < BREATH;
    this.sounding = this.live || this.struck || humming;
    this.struck = false;
    if (this.live) this.chordShift = chordShift;
  }

  private playChord(o: Readonly<ChordOptions>) {
    const fixed = PROGRESSIONS[o.progression];
    if (fixed && !this.song) this.degree = fixed[this.at % fixed.length];
    const root = chordRoot(this.degree, o);
    const steps = chordSteps(this.degree, o, o.format);
    // Another inversion only comes with another chord.
    const chord = JSON.stringify([root, steps]);
    if (chord !== this.voiced) this.voicing = voiceChord(root, steps, this.voicing, o.gap);
    this.voiced = chord;
    const plain = moveNotes(this.voicing, this.chordShift);
    this.plain = plain;
    this.shape = bendNotes(plain, this.sounding ? this.bends : [], this.bendBy, o, o.gap);
    const { shape } = this;
    this.moved = plain.flatMap((n, i): [number, number][] =>
      n === shape[i] ? [] : [[n, shape[i]]],
    );
    const next = this.sounding && o.chordLevel > 0 ? shape : [];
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
      const beat = this.clock.beat ?? 0;
      // Another finger goes on with its own riff from here; after a rest it starts from the top. On a
      // grid it keeps to the beat, however late the frame came.
      if (this.finger === null)
        this.riffFrom = o.melodyGrid > 0 ? Math.floor(beat / RIFF_NOTE) * RIFF_NOTE : beat;
      this.finger = finger;
      // The same note again has to be let go first to be heard.
      this.sing(null, 0);
    }
    this.bent = null;
  }

  private playMelody(o: Readonly<ChordOptions>) {
    if (this.finger === null) return this.sing(null, 0);
    const { root, steps } = this.harmony(o);
    const chord = chordShape(steps);
    let above: number;
    if (o.riffs) {
      const riff = riffNotes(RIFFS[this.finger], chord, o.gap);
      const beats = (this.clock.beat ?? 0) - this.riffFrom;
      above = riff[Math.max(0, Math.floor(beats / RIFF_NOTE)) % riff.length];
    } else above = fingerNote(this.finger, chord);
    this.sing(melodyRoot(root, this.plain) + above, o.melodyLevel);
  }

  private sing(note: number | null, level: number) {
    if (level <= 0) note = null;
    if (note === this.melody) return;
    if (this.melody !== null) this.notes.off(this.melody, "melody");
    if (note !== null) this.notes.on(note, level, "melody");
    this.melody = note;
  }
}
