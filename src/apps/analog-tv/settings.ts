// ANALOG TV settings: this app's slice of the persisted settings snapshot
// (lib/settingsShared.ts `Persisted` is the intersection of every app's
// slice). The defaults are spread into DEFAULTS in routes/index.tsx.

// Broadcast standard. "pal" = 625 lines / 50 Hz, YUV with the phase
// alternating every line (hue errors turn into a loss of saturation and faint
// Hanover bars). "ntsc" = 525 lines / 59.94 Hz, YIQ (hue errors turn the
// whole picture's tint, and the chroma is narrower so it bleeds more).
export type AnalogTvStandard = "pal" | "ntsc";
export const ANALOG_TV_STANDARDS: AnalogTvStandard[] = ["pal", "ntsc"];

export type AnalogTvSettings = {
  // ANALOG TV: an opt-in full-screen post-process that makes the frame look
  // like an analog broadcast picked up by an old TV set — see
  // ANALOG_TV_SHADER in apps/analog-tv/analogTvShader.ts. All amounts are
  // 0..1 unless noted.
  analogTvOn: boolean;
  analogTvStandard: AnalogTvStandard;
  /** COLOR (chroma gain): 0 = black and white, 1 = as broadcast, 2 = double. */
  analogTvSaturation: number;
  /** HUE (the TV's tint knob) in degrees, -180..180. */
  analogTvHue: number;
  /** TUNING: 0 = locked on the channel, 1 = far off (snow, phase error, tearing). */
  analogTvDetune: number;
  /** SNOW: grain/static noise in luma and chroma. */
  analogTvNoise: number;
  /** GHOSTING: strength of the multipath echo image. */
  analogTvGhosting: number;
  /** GHOST DISTANCE in CSS px to the right of the image. */
  analogTvGhostOffset: number;
  /** JITTER: horizontal line wobble / sync instability. */
  analogTvJitter: number;
  /** DOT CRAWL: chroma subcarrier leaking into luma as a crawling dot pattern. */
  analogTvDotCrawl: number;
  /** COLOR BLEED: horizontal chroma smear and delay. */
  analogTvChromaBleed: number;
  /** LUMA BLUR: horizontal softness of the picture (bandwidth). */
  analogTvLumaBlur: number;
  /** SCANLINES: darkness of the gaps between the standard's scan lines. */
  analogTvScanlines: number;
  /** VIGNETTE: darkened tube corners. */
  analogTvVignette: number;
  /** CURVATURE: barrel bulge of the picture tube. */
  analogTvCurvature: number;
  /** VERTICAL ROLL: speed of the picture rolling (lost vertical hold). */
  analogTvRoll: number;
};

export const ANALOG_TV_DEFAULTS: AnalogTvSettings = {
  analogTvOn: false,
  analogTvStandard: "pal",
  analogTvSaturation: 1.1,
  analogTvHue: 0,
  analogTvDetune: 0.15,
  analogTvNoise: 0.2,
  analogTvGhosting: 0.2,
  analogTvGhostOffset: 6,
  analogTvJitter: 0.2,
  analogTvDotCrawl: 0.25,
  analogTvChromaBleed: 0.5,
  analogTvLumaBlur: 0.35,
  analogTvScanlines: 0.3,
  analogTvVignette: 0.35,
  analogTvCurvature: 0,
  analogTvRoll: 0,
};

/** Every key AnalogTvSettings owns, in declaration order (presets, sharing). */
export const ANALOG_TV_SETTING_KEYS = Object.keys(ANALOG_TV_DEFAULTS) as (keyof AnalogTvSettings)[];
