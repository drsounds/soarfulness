// LUFTMOTSTÅND: optional air resistance above the water. Two parts, both fed
// into the wind sound (apps/wind/WindRuntime.ts sound(), through
// AirResistanceInput so wind doesn't depend on this app):
//
//  - Own motion: moving faster than a threshold makes the air rush past the
//    ears, louder into a headwind and quieter with a tailwind, panned to the
//    side it hits (apps/wind/wind.ts hearAir). Climbing and falling count too.
//  - Altitude layers: higher up, new winds join in one layer at a time. Each
//    layer starts at its own height, fades in over a ramp and keeps blowing
//    above it, so the air gets progressively windier the higher you go.
//
// Nothing happens at or under the water surface: everything fades in over the
// first metre above it.
//
// Direction convention as in apps/wind/wind.ts: `bearing` is where a layer's
// wind blows TOWARD (x = sin, z = cos).

import type { AirResistanceInput } from "@/apps/wind/wind";

export type AirLayer = {
  id: string;
  /** Height above the water (m) where this layer's wind starts. */
  height: number;
  /** Metres above `height` over which it fades in to full speed. */
  ramp: number;
  /** m/s at full strength. */
  speed: number;
  /** Degrees, 0..360: where it blows toward. */
  bearing: number;
  /** 0..1: how much the speed varies in gusts. */
  gust: number;
  on: boolean;
};

export const AIR_MAX_LAYERS = 8;
export const AIR_MAX_SPEED = 60;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

export function newAirLayerId() {
  return `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** The default ladder: four layers, each higher one stronger, veering with height. */
export function defaultAirLayers(): AirLayer[] {
  return [
    { id: "air1", height: 25, ramp: 25, speed: 3, bearing: 90, gust: 0.3, on: true },
    { id: "air2", height: 100, ramp: 60, speed: 6, bearing: 120, gust: 0.4, on: true },
    { id: "air3", height: 300, ramp: 150, speed: 10, bearing: 150, gust: 0.5, on: true },
    { id: "air4", height: 800, ramp: 300, speed: 16, bearing: 180, gust: 0.6, on: true },
  ];
}

/** A new layer above the highest one, a bit stronger. */
export function makeAirLayer(layers: readonly AirLayer[]): AirLayer {
  const top = [...layers].sort((a, b) => b.height - a.height)[0];
  return {
    id: newAirLayerId(),
    height: top ? Math.round(top.height * 2) : 25,
    ramp: top ? Math.max(10, Math.round(top.ramp * 1.5)) : 25,
    speed: top ? Math.min(AIR_MAX_SPEED, top.speed + 4) : 3,
    bearing: top ? norm360(top.bearing + 30) : 90,
    gust: top ? clamp(top.gust + 0.1, 0, 1) : 0.3,
    on: true,
  };
}

/** Keeps whatever a save, preset or share link holds to a sane layer list. */
export function sanitizeAirLayers(raw: unknown): AirLayer[] {
  if (!Array.isArray(raw)) return defaultAirLayers();
  const out: AirLayer[] = [];
  for (const l of raw) {
    if (!l || typeof l !== "object") continue;
    const o = l as Record<string, unknown>;
    out.push({
      id: typeof o.id === "string" && o.id ? o.id : newAirLayerId(),
      height: Math.max(0, num(o.height, 100)),
      ramp: Math.max(0, num(o.ramp, 50)),
      speed: Math.max(0, num(o.speed, 6)),
      bearing: norm360(num(o.bearing, 0)),
      gust: clamp(num(o.gust, 0.4), 0, 1),
      on: o.on !== false,
    });
    if (out.length >= AIR_MAX_LAYERS) break;
  }
  return out;
}

const smoothstep = (a: number, b: number, x: number) => {
  if (b <= a) return x >= a ? 1 : 0;
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** 0..1: how far a layer has faded in at a height above the water. */
export function layerMix(layer: AirLayer, heightAboveWater: number) {
  return smoothstep(layer.height, layer.height + layer.ramp, heightAboveWater);
}

/** 0..1: fades everything in over the first metre above the water surface. */
export function aboveWater(heightAboveWater: number) {
  return smoothstep(0, 1, heightAboveWater);
}

// Smooth value noise in 0..1 (same shape as the wind's gusts).
function gustNoise(t: number, seed: number) {
  const a = Math.sin(t * 0.29 + seed * 1.7);
  const b = Math.sin(t * 0.67 + seed * 4.1);
  const c = Math.sin(t * 1.7 + seed * 2.3);
  return (a * 0.5 + b * 0.33 + c * 0.17) * 0.5 + 0.5;
}

function seedOf(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 1000) / 37;
}

/**
 * The summed wind (m/s, world x / z) of every layer at this height and time,
 * gusts included, times `strength`. `t` is seconds (drives the gusts).
 */
export function layerWindAt(
  layers: readonly AirLayer[],
  heightAboveWater: number,
  t: number,
  strength = 1,
) {
  let x = 0,
    z = 0;
  if (strength <= 0) return { x, z };
  for (const l of layers) {
    if (!l.on || l.speed <= 0) continue;
    const mix = layerMix(l, heightAboveWater);
    if (mix <= 0) continue;
    const g = clamp(l.gust, 0, 1);
    const n = gustNoise(t, seedOf(l.id));
    const s = l.speed * mix * strength * (1 + g * (n - 0.4));
    const veer = g * 15 * (gustNoise(t * 0.6, seedOf(l.id) + 7) - 0.5);
    const r = ((l.bearing + veer) * Math.PI) / 180;
    x += Math.sin(r) * s;
    z += Math.cos(r) * s;
  }
  return { x, z };
}

/** The settings the air input is built from (a subset of AirResistanceSettings). */
export type AirShapeSettings = {
  airResistanceStrength: number;
  airResistanceThreshold: number;
  airResistanceVertical: boolean;
  airResistanceLayersOn: boolean;
  airResistanceLayersStrength: number;
  airResistanceLayers: readonly AirLayer[];
};

/** What the wind sound gets this frame, faded out at and under the water. */
export function airInput(
  s: Readonly<AirShapeSettings>,
  heightAboveWater: number,
  t: number,
): AirResistanceInput {
  const above = aboveWater(heightAboveWater);
  const layer = s.airResistanceLayersOn
    ? layerWindAt(s.airResistanceLayers, heightAboveWater, t, s.airResistanceLayersStrength)
    : { x: 0, z: 0 };
  return {
    layerWind: { x: layer.x * above, z: layer.z * above },
    motionStrength: Math.max(0, s.airResistanceStrength) * above,
    threshold: Math.max(0, s.airResistanceThreshold),
    vertical: s.airResistanceVertical,
  };
}
