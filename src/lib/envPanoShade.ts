// The environment skybox's look as GLSL, shared by the env dome
// (routes/index.tsx) and anything else that samples the same panorama and
// must match it pixel for pixel: apps/backdrop-3d's reconstructed objects.
//
// envPanoShade(d, bias, sunDisc) returns the display color of the panorama
// in world direction `d` with every backdrop effect applied: DYGNSTONING
// tint (uTint), DYGNSBYTE day/night cross-fade (uNightMix), SOLTONING
// (uSunTint), SOL I HIMLEN (uSunDisc, scaled by `sunDisc`), SNÖTÄCKE and the
// underwater murk. `bias` is a mip LOD bias (0 = sharp) for callers that
// want a blurred sample.

/** Uniform declarations envPanoShade reads. */
export const ENV_PANO_UNIFORMS_GLSL = /* glsl */ `
  uniform sampler2D uEnvTex;
  uniform float uRotY;
  uniform vec3 uTint;
  uniform sampler2D uEnvTexNight;
  uniform float uNightMix;
  uniform float uRotYNight;
  uniform vec3 uTintNight;
  uniform float uSunTint;
  uniform vec3 uSunTintColor;
  uniform float uSunTintSpread;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunDisc;
  uniform float uSunDiscRadius;
  uniform float uSunDiscGlow;
  uniform float uSnowCover;
  uniform vec3 uSnowLight;
  uniform float uSnowGray;
  uniform float uUnderwater;
  uniform float uTurbidity;
  uniform vec3 uFogColor;
`;

/** panoUv() and envPanoShade(); needs ENV_PANO_UNIFORMS_GLSL above it. */
export const ENV_PANO_SHADE_GLSL = /* glsl */ `
  vec2 panoUv(vec3 dir, float rotY) {
    float cr = cos(rotY);
    float sr = sin(rotY);
    vec3 d = vec3(cr * dir.x - sr * dir.z, dir.y, sr * dir.x + cr * dir.z);
    return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  }
  vec3 envPanoShade(vec3 d, float bias, float sunDisc) {
    // sRGB texture samples come back linear; this material writes
    // display values directly like every other custom shader here.
    vec3 col = pow(texture2D(uEnvTex, panoUv(d, uRotY), bias).rgb, vec3(1.0 / 2.2)) * uTint;
    if (uNightMix > 0.001) {
      vec3 night = pow(texture2D(uEnvTexNight, panoUv(d, uRotYNight), bias).rgb, vec3(1.0 / 2.2)) * uTintNight;
      col = mix(col, night, uNightMix);
    }
    // SOLTONING: at sunrise/sunset, warm the panorama in the sun's
    // color — most toward the sun and near the horizon — plus a soft
    // glow around the sun itself.
    if (uSunTint > 0.001) {
      float toward = max(dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 0.0);
      float horizon = 1.0 - abs(d.y);
      // HIMMELSLJUS: uSunTintSpread widens it up to the whole sky.
      float shape = (0.35 + 0.65 * toward * toward) * (0.4 + 0.6 * horizon * horizon);
      float k = min(1.0, uSunTint * mix(shape, 1.0, uSunTintSpread));
      vec3 warm = uSunTintColor;
      col *= mix(vec3(1.0), warm, k);
      col += warm * uSunTint * pow(max(dot(d, normalize(uSunDir)), 0.0), mix(12.0, 3.0, uSunTintSpread)) * 0.35;
    }
    // SOL I HIMLEN: a sun disc plus halo at the time-of-day sun
    // position, hidden once it's below the horizon line.
    float disc0 = uSunDisc * sunDisc;
    if (disc0 > 0.001) {
      vec3 sd = normalize(uSunDir);
      float ang = acos(clamp(dot(d, sd), -1.0, 1.0));
      float r = max(uSunDiscRadius, 1e-4);
      float disc = 1.0 - smoothstep(r * 0.8, r, ang);
      float halo = exp(-ang / (r * 3.0)) * 0.6 + exp(-ang / (r * 14.0)) * 0.25;
      float vis = smoothstep(-0.015, 0.01, d.y) * smoothstep(-0.12, 0.0, sd.y);
      vec3 sc = uSunColor / max(max(uSunColor.r, uSunColor.g), max(uSunColor.b, 1e-3));
      vec3 core = mix(vec3(1.0, 0.98, 0.92), sc, 0.45);
      col = mix(col, core * 1.4, disc * vis * disc0);
      col += sc * halo * uSunDiscGlow * vis * disc0;
    }
    if (uSnowCover > 0.001) {
      // SNÖTÄCKE: the ground below the horizon gets snow, keeping
      // some of its light/dark detail. The snow is lit like the rest
      // of the scene (uSnowLight): white by day, dim moonlit blue at
      // night, and the photo's own lights (windows, lamps) stay on
      // top of it. Colors are kept, just a little colder; GRÅ
      // BAKGRUND (uSnowGray) washes the whole backdrop out to gray.
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float k = clamp(uSnowCover, 0.0, 1.0);
      float light = max(dot(uSnowLight, vec3(0.299, 0.587, 0.114)), 0.05);
      float relLum = lum / light;
      col = mix(col, vec3(lum) * vec3(0.95, 0.98, 1.05), mix(0.12, 0.55, uSnowGray) * k);
      vec3 orig = col;
      float ground = 1.0 - smoothstep(-0.02, 0.12, d.y);
      float snowAmt = k * mix(0.35, 0.85, ground) * smoothstep(0.02, 0.35, relLum + 0.15);
      vec3 snow = vec3(0.88, 0.91, 0.97) * (0.8 + 0.3 * min(relLum, 1.5)) * uSnowLight;
      col = mix(col, snow, snowAmt);
      col = mix(col, max(col, orig), 1.0 - light);
    }
    if (uUnderwater > 0.001) {
      float murk = clamp(uUnderwater * (0.25 + uTurbidity * 0.7), 0.0, 1.0);
      col = mix(col, uFogColor, murk);
    }
    return col;
  }
`;
