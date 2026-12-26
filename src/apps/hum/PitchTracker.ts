// Follows the pitch of one humming voice. No microphone, no drawing.

/** Lowest and highest note of a voice, Hz. */
const LOW = 65;
const HIGH = 1050;
/** Enough to tell the pitches of a voice apart, and quick to go through on every frame. */
const RATE = 12000;
/** How clear the pitch has to be, 0..1, to begin a note and to go on with one. */
const CLEAR = 0.86;
const STILL_CLEAR = 0.75;
/** A new note counts once it has lasted this long, and a leap of an octave longer (seconds). */
const SETTLE = 0.05;
const SETTLE_OCTAVE = 0.12;
/** A note goes on through this much silence. */
const HOLD = 0.09;

const toMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/** The pitch in `data` in Hz and how clear it is, by normalized autocorrelation. */
export function readPitchOf(
  data: Float32Array,
  sampleRate: number,
): { hz: number; clarity: number } | null {
  const step = Math.max(1, Math.round(sampleRate / RATE));
  const rate = sampleRate / step;
  const n = Math.floor(data.length / step);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < step; k++) sum += data[i * step + k];
    x[i] = sum / step;
  }
  const min = Math.floor(rate / HIGH);
  const max = Math.min(n >> 1, Math.ceil(rate / LOW));
  const r = new Float32Array(max + 2);
  for (let lag = min - 1; lag <= max + 1; lag++) {
    let xy = 0;
    let power = 0;
    for (let i = 0; i + lag < n; i++) {
      xy += x[i] * x[i + lag];
      power += x[i] * x[i] + x[i + lag] * x[i + lag];
    }
    r[lag] = power > 0 ? (2 * xy) / power : 0;
  }
  let best = 0;
  const peaks: number[] = [];
  for (let lag = min; lag <= max; lag++)
    if (r[lag] > r[lag - 1] && r[lag] >= r[lag + 1]) {
      peaks.push(lag);
      best = Math.max(best, r[lag]);
    }
  // The first peak nearly as good as the best one: later ones are octaves below.
  const lag = peaks.find((p) => r[p] > best * 0.92);
  if (lag === undefined || best <= 0) return null;
  const bend = r[lag - 1] - 2 * r[lag] + r[lag + 1];
  const shift = bend === 0 ? 0 : (0.5 * (r[lag - 1] - r[lag + 1])) / bend;
  return { hz: rate / (lag + shift), clarity: r[lag] };
}

export class PitchTracker {
  /** The note being hummed (MIDI, with its fraction), or null. */
  note: number | null = null;
  private candidate: number | null = null;
  private since = 0;
  private heard = -Infinity;

  /** `floor`: loudness (RMS) under which nothing counts. */
  read(data: Float32Array, sampleRate: number, time: number, floor: number): number | null {
    let power = 0;
    for (const v of data) power += v * v;
    const loud = Math.sqrt(power / data.length) > floor * (this.note === null ? 1 : 0.6);
    const pitch = loud ? readPitchOf(data, sampleRate) : null;
    const clear = !!pitch && pitch.clarity > (this.note === null ? CLEAR : STILL_CLEAR);
    if (!clear) {
      this.candidate = null;
      if (time - this.heard > HOLD) this.note = null;
      return this.note;
    }
    this.heard = time;
    const note = toMidi(pitch.hz);
    if (this.note !== null && Math.abs(note - this.note) < 0.8) {
      // Vibrato and slides within a note: follow them softly.
      this.note += (note - this.note) * 0.35;
      this.candidate = null;
      return this.note;
    }
    if (this.candidate === null || Math.abs(note - this.candidate) > 0.8) {
      this.candidate = note;
      this.since = time;
    } else this.candidate = note;
    const leap = this.note === null ? 0 : Math.abs(note - this.note);
    // Reading a voice an octave wrong is the common mistake, and it doesn't last.
    const settle = Math.abs(leap - 12) < 1 ? SETTLE_OCTAVE : SETTLE;
    if (time - this.since >= settle) {
      this.note = note;
      this.candidate = null;
    }
    return this.note;
  }

  reset() {
    this.note = this.candidate = null;
    this.heard = -Infinity;
  }
}
