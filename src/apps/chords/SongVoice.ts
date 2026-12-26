import type { NoteSet } from "@/apps/theremin/types";
import type { HumInput, Notes } from "./ChordPlayer";
import type { Key } from "./harmony";
import { HeldNotes } from "./HeldNotes";
import { voices } from "./HumVoice";
import { fromStep, indexAt, type Song } from "./song";

/** Beats between a note and the next one, so the same note twice is heard twice. */
const BREATH = 0.03;

/** Plays the melody of a song. */
export class SongVoice {
  private readonly held: HeldNotes;
  private playing = -1;

  constructor(notes: Notes) {
    this.held = new HeldNotes(notes, "song");
  }

  /** `beat`: where in the song it is. */
  frame(song: Song, beat: number, hum: HumInput, key: Key, scale: NoteSet) {
    const i = indexAt(song.notes, beat);
    if (i !== this.playing) this.held.release();
    this.playing = i;
    const note = song.notes[i];
    const sounds = note && beat < note.beat + note.beats - BREATH;
    this.held.set(sounds ? voices(fromStep(note, key), hum, scale) : [], hum.level);
  }

  release() {
    this.held.release();
    this.playing = -1;
  }
}
