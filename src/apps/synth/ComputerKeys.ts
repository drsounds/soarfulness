import type { KeyBus } from "./KeyBus";

/**
 * Physical positions, so it is the same piano on every keyboard layout: the home row is the white
 * keys, the row above it the black ones.
 */
const KEY_CODES =
  "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon".split(
    " ",
  );

/** Plays the computer keyboard as a piano: A to ; are the notes, from `base` and up. */
export class ComputerKeys {
  /** Note of the first key, MIDI number. */
  base = 60;
  /** Which note each held key started, so an octave change can't leave one hanging. */
  private readonly down = new Map<string, number>();
  private listening = false;

  constructor(private readonly keys: KeyBus) {}

  listen(on: boolean) {
    if (on === this.listening) return;
    this.listening = on;
    const change = on ? "addEventListener" : "removeEventListener";
    window[change]("keydown", this.onDown as EventListener);
    window[change]("keyup", this.onUp as EventListener);
    window[change]("blur", this.releaseAll);
    if (!on) this.releaseAll();
  }

  private readonly onDown = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
    const step = KEY_CODES.indexOf(e.code);
    if (step < 0 || this.down.has(e.code)) return;
    this.down.set(e.code, this.base + step);
    this.keys.on(this.base + step, 0.8, "computer");
  };

  private readonly onUp = (e: KeyboardEvent) => {
    const note = this.down.get(e.code);
    if (note === undefined) return;
    this.down.delete(e.code);
    this.keys.off(note, "computer");
  };

  private readonly releaseAll = () => {
    this.down.clear();
    this.keys.releaseAll("computer");
  };
}
