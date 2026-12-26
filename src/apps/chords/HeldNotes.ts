import type { NoteSource, Notes } from "./ChordPlayer";

/** Notes held for one source: say which should sound, and only the changes are played. */
export class HeldNotes {
  private held: readonly number[] = [];

  constructor(
    private readonly notes: Notes,
    private readonly source: NoteSource,
  ) {}

  set(wanted: readonly number[], level: number) {
    const next = level > 0 ? [...new Set(wanted)] : [];
    for (const n of this.held) if (!next.includes(n)) this.notes.off(n, this.source);
    for (const n of next) if (!this.held.includes(n)) this.notes.on(n, level, this.source);
    this.held = next;
  }

  release() {
    this.set([], 0);
  }
}
