import { ENV_PANO_SHADE_GLSL, ENV_PANO_UNIFORMS_GLSL } from "@/lib/envPanoShade";

// 3D-BAKGRUND material: the skybox photo projected onto the objects from the
// capture point (uAnchor), shaded with the env dome's own envPanoShade() so
// tint, day/night blend, sun tint, snow and underwater murk match the dome
// exactly.
//
// Seam handling ("side fade"):
//  - Faces that don't face the capture point (roofs, backs, the flanks of
//    the front bulge) would smear the photo into streaks. There the sharp
//    photo fades into a blurred sample of the object's own body, lit by the
//    sun, so the volume reads as a solid colour instead of a stretched copy.
//  - Seen from far off the capture ray, the front fades toward that soft
//    tone too.
//  - Each object's left and right end fade out over uEdgeFade radians into
//    the filled-in sky on the dome behind it, so no hard vertical cut shows
//    from any direction. Pieces cut from one long skyline share their
//    joining edge exactly, so they need no fade there.

export const BACKDROP_VERTEX = /* glsl */ `
  attribute float aEdge;
  attribute float aFace;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vEdge;
  varying float vFace;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = mat3(modelMatrix) * normal;
    vEdge = aEdge;
    vFace = aFace;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const BACKDROP_FRAGMENT = /* glsl */ `
  ${ENV_PANO_UNIFORMS_GLSL}
  ${ENV_PANO_SHADE_GLSL}
  uniform vec3 uAnchor;
  uniform float uEdgeFade;
  uniform float uSideFade;
  uniform float uOpacity;
  uniform float uDebug;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vEdge;
  varying float vFace;
  void main() {
    vec3 d = normalize(vWorld - uAnchor);
    vec3 v = normalize(vWorld - cameraPosition);
    vec3 n = normalize(vN);
    if (dot(n, v) > 0.0) n = -n;
    // How stretched the projected photo is on this face.
    float stretch = vFace > 0.5 ? 1.0 : 1.0 - smoothstep(0.2, 0.6, abs(dot(n, d)));
    // How far the view ray strays from the ray the photo was taken along.
    float off = 1.0 - smoothstep(0.9, 0.998, dot(v, d));
    float side = clamp(max(stretch, off * 0.6), 0.0, 1.0) * uSideFade;
    vec3 col = envPanoShade(d, 0.0, 0.0);
    if (side > 0.001) {
      // The object's own body, blurred: aim halfway down toward the
      // horizon so a roof doesn't pick up the sky above it.
      vec3 body = normalize(vec3(d.x, d.y * 0.5, d.z));
      vec3 soft = envPanoShade(body, 5.0, 0.0);
      float lit = 0.6 + 0.4 * max(dot(n, normalize(uSunDir)), 0.0);
      col = mix(col, soft * lit, side);
    }
    if (uDebug > 0.5) {
      vec3 dbg = vFace < 0.5 ? vec3(1.0, 0.2, 0.2) : vFace < 1.5 ? vec3(0.2, 1.0, 0.3) : vec3(0.3, 0.4, 1.0);
      col = mix(col, dbg, 0.45);
    }
    float a = smoothstep(0.0, max(uEdgeFade, 1e-4), vEdge) * uOpacity;
    gl_FragColor = vec4(col, a);
  }
`;
