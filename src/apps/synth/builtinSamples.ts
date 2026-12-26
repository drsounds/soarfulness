import { clamp } from "@/apps/theremin/util";
import { seededRandom } from "./random";

// Two samples that come with the app, computed instead of shipped as files, so grains and
// impulse responses have something to chew on before the user uploads anything.

export const BUILTIN_SAMPLES = [
  { id: "builtin:choir", nameKey: "dial.synth.builtin.choir", rootNote: 57 },
  { id: "builtin:glass", nameKey: "dial.synth.builtin.glass", rootNote: 69 },
] as const;
export type BuiltinId = (typeof BUILTIN_SAMPLES)[number]["id"];

export const isBuiltin = (id: string): id is BuiltinId => BUILTIN_SAMPLES.some((s) => s.id === id);

export function renderBuiltin(id: BuiltinId, sampleRate: number): Float32Array<ArrayBuffer> {
  return id === "builtin:choir" ? choir(sampleRate) : glass(sampleRate);
}

/** Five detuned voices singing "ah" that slowly turns into "oo", at A3. */
function choir(sampleRate: number) {
  const seconds = 4;
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  const random = seededRandom(7);
  for (let voice = 0; voice < 5; voice++) {
    const f0 = 220 * 2 ** (((voice - 2) * 7) / 1200);
    const vibratoHz = 4.6 + random() * 1.2;
    const phase0 = random() * Math.PI * 2;
    // Loudness of every harmonic for "ah" and for "oo", split over sine and cosine by its phase.
    const harmonics: { ahSin: number; ahCos: number; ooSin: number; ooCos: number }[] = [];
    for (let h = 1; h * f0 < 5000; h++) {
      const f = h * f0;
      const formant = (center: number, width: number) => Math.exp(-(((f - center) / width) ** 2));
      const ah = formant(700, 180) + 0.6 * formant(1150, 200) + 0.25 * formant(2600, 350) + 0.02;
      const oo = formant(320, 140) + 0.35 * formant(800, 160) + 0.08 * formant(2400, 300) + 0.02;
      const phase = random() * Math.PI * 2;
      const sin = Math.cos(phase) / Math.sqrt(h);
      const cos = Math.sin(phase) / Math.sqrt(h);
      harmonics.push({ ahSin: ah * sin, ahCos: ah * cos, ooSin: oo * sin, ooCos: oo * cos });
    }
    for (let i = 0; i < out.length; i++) {
      const t = i / sampleRate;
      const m = t / seconds;
      const wobble = (0.9 / vibratoHz) * Math.sin(2 * Math.PI * vibratoHz * t + phase0);
      const angle = 2 * Math.PI * f0 * t + wobble;
      // Each harmonic is the one before turned by the same angle: no sine per harmonic, which
      // would freeze a phone for seconds when the instrument starts.
      const stepCos = Math.cos(angle);
      const stepSin = Math.sin(angle);
      let c = stepCos;
      let s = stepSin;
      for (const h of harmonics) {
        out[i] += (h.ahSin * (1 - m) + h.ooSin * m) * s + (h.ahCos * (1 - m) + h.ooCos * m) * c;
        const next = c * stepCos - s * stepSin;
        s = s * stepCos + c * stepSin;
        c = next;
      }
    }
  }
  return finish(out, sampleRate, 0.08);
}

/** A struck wine glass at A4: a few inharmonic partials, each fading at its own speed. */
function glass(sampleRate: number) {
  const out = new Float32Array(Math.floor(3 * sampleRate));
  const partials = [
    [1, 1, 1.1],
    [2.32, 0.5, 1.9],
    [4.25, 0.32, 3],
    [6.63, 0.18, 4.4],
    [9.38, 0.08, 6.5],
  ];
  for (const [ratio, amp, decay] of partials)
    for (let i = 0; i < out.length; i++) {
      const t = i / sampleRate;
      out[i] += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * 440 * ratio * t);
    }
  return finish(out, sampleRate, 0.004);
}

function finish(out: Float32Array<ArrayBuffer>, sampleRate: number, fadeSeconds: number) {
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const fade = Math.floor(fadeSeconds * sampleRate);
  for (let i = 0; i < out.length; i++) {
    const edge = clamp(Math.min(i, out.length - 1 - i) / fade, 0, 1);
    out[i] *= (0.8 / (peak || 1)) * edge;
  }
  return out;
}
