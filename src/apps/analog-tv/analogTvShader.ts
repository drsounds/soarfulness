import * as THREE from "three";
import type { AnalogTvSettings, AnalogTvStandard } from "./settings";

// ANALOG TV post-process: makes the frame look like an analog PAL or NTSC
// broadcast watched on an old picture tube. Per pixel it:
//
// 1. bends the picture (CURVATURE) and rolls it vertically (VERTICAL ROLL,
//    with a dark vertical-blanking bar at the seam);
// 2. shifts each scan line sideways (JITTER, plus tearing from TUNING);
// 3. encodes the color like the broadcast does — luma (Y) plus two chroma
//    components (YUV for PAL, YIQ for NTSC) — and filters them horizontally
//    the way the narrow broadcast bandwidth does: a soft luma (LUMA BLUR)
//    and a much wider, delayed chroma (COLOR BLEED; NTSC's narrower chroma
//    smears a bit more);
// 4. adds a multipath echo of the picture to the right (GHOSTING);
// 5. lets the chroma subcarrier leak into luma as the crawling checkerboard
//    of a composite signal, and fine luma detail into chroma as rainbows
//    (DOT CRAWL; the pattern moves per field and is diagonal in PAL);
// 6. turns the tint (HUE) and gain (COLOR); a TUNING phase error turns the
//    hue on NTSC but costs saturation and leaves faint alternating
//    Hanover bars on PAL;
// 7. adds snow, chroma streaks and sparkles (SNOW, more when off-tune);
// 8. darkens the gaps between the standard's 576 (PAL) or 480 (NTSC)
//    visible scan lines (SCANLINES) and the tube's corners (VIGNETTE).
//
// Animated noise is quantized to the field rate (50 Hz PAL, 59.94 Hz NTSC).
// Offsets are in CSS pixels (uPx = device pixel ratio) so the look is the
// same at any UPPLÖSNING.

export const ANALOG_TV_STANDARD_INDEX: Record<AnalogTvStandard, number> = {
  pal: 0,
  ntsc: 1,
};

export const ANALOG_TV_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uPx: { value: 1 },
    uTime: { value: 0 },
    uStandard: { value: 0 },
    uSaturation: { value: 1.1 },
    uHue: { value: 0 },
    uDetune: { value: 0.15 },
    uNoise: { value: 0.2 },
    uGhost: { value: 0.2 },
    uGhostOffset: { value: 6 },
    uJitter: { value: 0.2 },
    uDotCrawl: { value: 0.25 },
    uChromaBleed: { value: 0.5 },
    uLumaBlur: { value: 0.35 },
    uScanlines: { value: 0.3 },
    uVignette: { value: 0.35 },
    uCurvature: { value: 0 },
    uRollPos: { value: 0 },
    uRollOn: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uPx;
    uniform float uTime;
    uniform int uStandard;
    uniform float uSaturation;
    uniform float uHue;
    uniform float uDetune;
    uniform float uNoise;
    uniform float uGhost;
    uniform float uGhostOffset;
    uniform float uJitter;
    uniform float uDotCrawl;
    uniform float uChromaBleed;
    uniform float uLumaBlur;
    uniform float uScanlines;
    uniform float uVignette;
    uniform float uCurvature;
    uniform float uRollPos;
    uniform float uRollOn;
    varying vec2 vUv;

    const float PI = 3.14159265;

    // Dave Hoskins' "hash without sine": well spread for integer inputs.
    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    float vnoise(float x) {
      float i = floor(x);
      float f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(hash(vec2(i, 0.37)), hash(vec2(i + 1.0, 0.37)), f);
    }

    // PAL encodes color as YUV, NTSC as YIQ (YUV turned by 33 degrees).
    vec3 encode(vec3 c) {
      float y = dot(c, vec3(0.299, 0.587, 0.114));
      if (uStandard == 0) {
        return vec3(y, dot(c, vec3(-0.14713, -0.28886, 0.436)), dot(c, vec3(0.615, -0.51499, -0.10001)));
      }
      return vec3(y, dot(c, vec3(0.5959, -0.2746, -0.3213)), dot(c, vec3(0.2115, -0.5227, 0.3112)));
    }
    vec3 decode(vec3 s) {
      if (uStandard == 0) {
        return vec3(
          s.x + 1.13983 * s.z,
          s.x - 0.39465 * s.y - 0.58060 * s.z,
          s.x + 2.03211 * s.y
        );
      }
      return vec3(
        s.x + 0.956 * s.y + 0.619 * s.z,
        s.x - 0.272 * s.y - 0.647 * s.z,
        s.x - 1.106 * s.y + 1.703 * s.z
      );
    }
    vec2 rot(vec2 c, float a) {
      float cs = cos(a);
      float sn = sin(a);
      return vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
    }
    vec3 fetch(vec2 uv) {
      return clamp(texture2D(tDiffuse, uv).rgb, 0.0, 1.0);
    }

    void main() {
      bool pal = uStandard == 0;
      float lines = pal ? 576.0 : 480.0;
      // Kept small: the hash loses precision on large inputs.
      float field = mod(floor(uTime * (pal ? 50.0 : 59.94)), 600.0);
      float detune = clamp(uDetune, 0.0, 1.0);

      // 1. Tube curvature (barrel) — outside the bent picture is black.
      vec2 uv = vUv;
      if (uCurvature > 0.0) {
        vec2 c = uv * 2.0 - 1.0;
        c *= 1.0 + uCurvature * 0.12 * dot(c, c);
        c += c * (c.yx * c.yx) * uCurvature * 0.18;
        uv = c * 0.5 + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }
      }
      vec2 screenUv = uv;
      // Vertical roll: the picture slides up through a black blanking bar.
      uv.y = fract(uv.y + uRollPos);

      // 2. Per-line horizontal shift, in CSS px.
      float line = floor(uv.y * lines);
      float shift =
        (vnoise(line * 0.21 + uTime * 9.0) - 0.5) * 2.0 * uJitter * 2.5 +
        sin(uv.y * 14.0 + uTime * 1.7) * uJitter * 1.2 +
        (hash(vec2(line, field)) - 0.5) * detune * detune * 14.0;
      // Off-tune: a torn band that wanders down the picture.
      float tearY = fract(uTime * 0.07);
      float tear = smoothstep(0.08, 0.0, abs(uv.y - tearY)) * detune * detune * 30.0;
      shift += tear * (vnoise(uv.y * 40.0 + uTime * 3.0) - 0.3);
      float pxX = uPx / uResolution.x;
      uv.x += shift * pxX;

      // 3. Bandwidth: a soft luma and a wide, delayed chroma.
      float lumaStep = (0.35 + uLumaBlur * 1.6) * pxX;
      float lumaSum = 0.0;
      float lumaW = 0.0;
      for (int i = -3; i <= 3; i++) {
        float fi = float(i);
        float w = exp(-0.5 * fi * fi / 2.25);
        lumaSum += encode(fetch(vec2(uv.x + fi * lumaStep, uv.y))).x * w;
        lumaW += w;
      }
      float yv = lumaSum / lumaW;
      float ySharp = encode(fetch(uv)).x;

      float chromaStep = (0.5 + uChromaBleed * 2.6) * (pal ? 1.0 : 1.35) * pxX;
      float chromaDelay = uChromaBleed * 3.0 * pxX;
      vec2 chroma = vec2(0.0);
      float chromaW = 0.0;
      for (int i = -4; i <= 4; i++) {
        float fi = float(i);
        float w = exp(-0.5 * fi * fi / 6.0);
        chroma += encode(fetch(vec2(uv.x - chromaDelay + fi * chromaStep, uv.y))).yz * w;
        chromaW += w;
      }
      chroma /= chromaW;

      // 4. Ghost: an echo of the signal arriving a little later.
      float ghost = clamp(uGhost + detune * 0.25, 0.0, 1.0);
      if (ghost > 0.0) {
        vec3 g = encode(fetch(vec2(uv.x - uGhostOffset * pxX, uv.y)));
        yv = mix(yv, g.x, ghost * 0.35);
        chroma = mix(chroma, g.yz, ghost * 0.2);
      }

      // 5. Composite crosstalk: subcarrier into luma (dot crawl) and fine
      // luma detail into chroma (cross-color rainbows).
      // About 230 (PAL) / 186 (NTSC) subcarrier cycles per active line; the
      // phase steps a quarter (PAL) or half (NTSC) cycle per line and field.
      float cycles = pal ? 230.0 : 186.0;
      float phase = pal
        ? uv.x * cycles * 2.0 * PI + (line + field) * PI * 0.5
        : uv.x * cycles * 2.0 * PI + (line + field) * PI;
      vec2 carrier = vec2(cos(phase), sin(phase));
      float detail = ySharp - yv;
      yv += uDotCrawl * 0.3 * dot(chroma, carrier);
      chroma += uDotCrawl * 0.5 * detail * carrier;

      // 6. Tint and color gain; tuning phase error.
      float phaseErr = detune * 0.9 * (vnoise(uTime * 0.6) - 0.5) * 2.0 + detune * 0.25;
      chroma = rot(chroma, uHue);
      if (pal) {
        // PAL's line-alternating phase cancels the error in the delay line:
        // the hue holds but the color fades, with faint Hanover bars left.
        float alt = mod(line, 2.0) < 1.0 ? 1.0 : -1.0;
        chroma = mix(chroma * cos(phaseErr), rot(chroma, phaseErr * alt), 0.2);
      } else {
        chroma = rot(chroma, phaseErr);
      }
      // A receiver's color killer drops chroma when the signal gets too weak.
      chroma *= uSaturation * smoothstep(1.0, 0.65, detune);

      // 7. Snow, chroma streaks, sparkles.
      float snow = clamp(uNoise + detune * 0.6, 0.0, 1.5);
      vec2 fc = floor(gl_FragCoord.xy / uPx);
      yv += (hash(fc + vec2(field * 7.0, field * 3.0)) - 0.5) * snow * 0.35;
      vec2 streakCell = vec2(floor(fc.x / 6.0), line);
      chroma += (vec2(hash(streakCell + field * 3.1), hash(streakCell + field * 5.7 + 9.0)) - 0.5) * snow * 0.12;
      // Sparkles: a few short white streaks per field, more when off-tune.
      float sparkX = hash(vec2(field, line + 11.0));
      float spark = step(1.0 - snow * 0.01, hash(vec2(line, field + 5.0)));
      yv += spark * smoothstep(0.06, 0.0, abs(uv.x - sparkX)) * 0.5;
      // Unsteady black level / brightness flicker.
      yv *= 1.0 + (hash(vec2(field, 1.7)) - 0.5) * 0.04 * (snow + detune);

      vec3 col = clamp(decode(vec3(yv, chroma)), 0.0, 1.0);

      // 8. Scan line gaps, tube vignette, vertical blanking bar.
      float period = max(2.0, uResolution.y / lines);
      float sPos = fract(gl_FragCoord.y / period);
      col *= 1.0 - uScanlines * 0.55 * (0.5 - 0.5 * cos(sPos * 2.0 * PI));
      vec2 v = screenUv * (1.0 - screenUv);
      col *= pow(clamp(v.x * v.y * 16.0, 0.0, 1.0), uVignette * 0.6);
      if (uRollOn > 0.5) {
        col *= smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.97, uv.y);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/** Per-frame: copies the settings into the pass's uniforms. */
export function updateAnalogTvUniforms(
  u: (typeof ANALOG_TV_SHADER)["uniforms"],
  s: AnalogTvSettings,
  timeSec: number,
  pixelRatio: number,
  rollPos: number,
) {
  u.uPx.value = pixelRatio;
  u.uTime.value = timeSec;
  u.uStandard.value = ANALOG_TV_STANDARD_INDEX[s.analogTvStandard] ?? 0;
  u.uSaturation.value = s.analogTvSaturation;
  u.uHue.value = (s.analogTvHue * Math.PI) / 180;
  u.uDetune.value = s.analogTvDetune;
  u.uNoise.value = s.analogTvNoise;
  u.uGhost.value = s.analogTvGhosting;
  u.uGhostOffset.value = s.analogTvGhostOffset;
  u.uJitter.value = s.analogTvJitter;
  u.uDotCrawl.value = s.analogTvDotCrawl;
  u.uChromaBleed.value = s.analogTvChromaBleed;
  u.uLumaBlur.value = s.analogTvLumaBlur;
  u.uScanlines.value = s.analogTvScanlines;
  u.uVignette.value = s.analogTvVignette;
  u.uCurvature.value = s.analogTvCurvature;
  u.uRollPos.value = rollPos;
  u.uRollOn.value = s.analogTvRoll > 0 ? 1 : 0;
}
