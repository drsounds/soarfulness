export type KeySource = "computer" | "screen" | "chord" | "melody" | "hum" | "song" | "step";
export type KeyEvent = {
  type: "on" | "off";
  /** MIDI note number (60 = middle C). */
  note: number;
  /** 0..1 */
  velocity: number;
  source: KeySource;
};

/**
 * Every key press goes through here, whatever it came from, so the sound sources and the
 * on-screen keys see the same events. A note held from two places sounds until both let go.
 */
export class KeyBus {
  private readonly held = new Map<number, Set<KeySource>>();
  private readonly listeners = new Set<(e: KeyEvent) => void>();

  on(note: number, velocity: number, source: KeySource) {
    const sources = this.held.get(note);
    if (sources?.has(source)) return;
    if (sources) sources.add(source);
    else {
      this.held.set(note, new Set([source]));
      this.emit({ type: "on", note, velocity, source });
    }
  }

  off(note: number, source: KeySource) {
    const sources = this.held.get(note);
    if (!sources?.delete(source) || sources.size > 0) return;
    this.held.delete(note);
    this.emit({ type: "off", note, velocity: 0, source });
  }

  /** Lets go of everything held by `source` (window lost focus). */
  releaseAll(source: KeySource) {
    for (const note of [...this.held.keys()]) this.off(note, source);
  }

  isHeld(note: number): boolean {
    return this.held.has(note);
  }

  heldNotes(): number[] {
    return [...this.held.keys()].sort((a, b) => a - b);
  }

  subscribe(listener: (e: KeyEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(e: KeyEvent) {
    for (const l of [...this.listeners]) l(e);
  }
}
