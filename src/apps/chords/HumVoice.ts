import { nearestScaleNote, stepInScale } from "@/apps/theremin/music";
import type { NoteSet } from "@/apps/theremin/types";
import type { HumInput, Notes } from "./ChordPlayer";
import { HeldNotes } from "./HeldNotes";

/** Plays the hummed note on the beat, in the harmony, with its second voice. */
export class HumVoice {
  private readonly held: HeldNotes;
  /** The hummed note that sounds, as it was sung. */
  private sung: number | null = null;
  /** The latest note hummed since the last line. */
  private heard: number | null = null;
  /** A pause since the note began: the same note after it is a new one. */
  private paused = false;

  constructor(notes: Notes) {
    this.held = new HeldNotes(notes, "hum");
  }

  /** `opens`: this is a line of the melody's grid, where changes take effect. */
  frame(hum: HumInput, opens: boolean, chord: NoteSet, scale: NoteSet) {
    if (!hum.melody) return this.release();
    const { note } = hum;
    if (note !== null) this.heard = note;
    const place = (n: number) => snapTo(n, hum, chord, scale);
    if (opens) {
      if (this.paused) this.held.release();
      // A note too short to reach the line is still heard on it.
      this.sung = note ?? this.heard;
      this.heard = null;
      this.paused = false;
    }
    if (note === null) this.paused = true;
    this.held.set(this.sung === null ? [] : voices(place(this.sung), hum, scale), hum.level);
  }

  release() {
    this.held.release();
    this.sung = this.heard = null;
    this.paused = false;
  }
}

function snapTo(note: number, { snap }: HumInput, chord: NoteSet, scale: NoteSet): number {
  if (snap === "off") return Math.round(note);
  const { root, steps } = snap === "chord" ? chord : scale;
  return nearestScaleNote(note, steps, root);
}

/** The note where it is played, and the second voice an interval of the scale away. */
export function voices(
  note: number,
  { octave, interval }: Pick<HumInput, "octave" | "interval">,
  { root, steps }: NoteSet,
): number[] {
  const first = note + 12 * octave;
  if (interval === 0) return [first];
  return [first, stepInScale(nearestScaleNote(first, steps, root), steps, root, interval)];
}
