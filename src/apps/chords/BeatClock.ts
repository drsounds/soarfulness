/** What a change can wait for: nothing, the next half beat, beat or bar. */
export const TIMINGS = ["off", "half", "beat", "bar"] as const;
export type Timing = (typeof TIMINGS)[number];
/** Beats in a bar to choose from. */
export const METERS: readonly number[] = [2, 3, 4, 5, 6, 7];

/** The grid in beats; 0 is no grid. */
export const gridOf = (timing: Timing, meter: number) =>
  ({ off: 0, half: 0.5, beat: 1, bar: meter })[timing];

/** Beats and bars, counted from the first note. Changes of tempo never make it jump. */
export class BeatClock {
  /** Beats since the start; null while stopped. */
  beat: number | null = null;
  private before = 0;
  private time = 0;

  tick(time: number, tempo: number) {
    if (this.beat !== null) {
      this.before = this.beat;
      this.beat += (Math.max(0, time - this.time) * tempo) / 60;
    }
    this.time = time;
  }

  /** The first beat of the first bar is now. */
  start() {
    this.beat = 0;
    this.before = -1e-9;
  }

  stop() {
    this.beat = null;
  }

  /** Whether changes take effect in this frame: on a line of the grid, and any time without one. */
  opens(grid: number): boolean {
    if (this.beat === null || grid <= 0) return true;
    return Math.floor(this.beat / grid) !== Math.floor(this.before / grid);
  }
}
