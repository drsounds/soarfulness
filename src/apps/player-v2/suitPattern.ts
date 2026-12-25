import * as THREE from "three";
import type { PlayerV2SuitPattern } from "./settings";

// The bathing suit's printed pattern: drawn once per change on a small
// canvas (suit color underneath, pattern color on top) and used as the
// suit material's color map. "plain" uses no map at all.

const SIZE = 256;

function draw(
  ctx: CanvasRenderingContext2D,
  pattern: PlayerV2SuitPattern,
  base: string,
  ink: string,
) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  switch (pattern) {
    case "stripes":
      for (let y = 0; y < SIZE; y += 32) ctx.fillRect(0, y, SIZE, 12);
      break;
    case "dots":
      for (let y = 0; y < SIZE; y += 32)
        for (let x = 0; x < SIZE; x += 32) {
          ctx.beginPath();
          ctx.arc(x + ((y / 32) % 2) * 16 + 8, y + 16, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    case "checks":
      for (let y = 0; y < SIZE; y += 32)
        for (let x = (y / 32) % 2 === 0 ? 0 : 32; x < SIZE; x += 64) ctx.fillRect(x, y, 32, 32);
      break;
    case "waves":
      ctx.lineWidth = 7;
      for (let y = 16; y < SIZE + 16; y += 32) {
        ctx.beginPath();
        for (let x = 0; x <= SIZE; x += 4) {
          const yy = y + Math.sin((x / SIZE) * Math.PI * 4) * 8;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
    case "scales":
      ctx.lineWidth = 4;
      for (let y = 0; y < SIZE + 32; y += 24)
        for (let x = 0; x < SIZE + 32; x += 32) {
          ctx.beginPath();
          ctx.arc(x + ((y / 24) % 2) * 16, y, 16, 0, Math.PI);
          ctx.stroke();
        }
      break;
    case "plain":
      break;
  }
}

/** A repeat-wrapped color map for the pattern, or null for "plain" (or without a DOM). */
export function makeSuitPatternTexture(
  pattern: PlayerV2SuitPattern,
  base: string,
  ink: string,
  repeat: number,
): THREE.CanvasTexture | null {
  if (pattern === "plain" || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(ctx, pattern, base, ink);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const r = Math.max(0.1, Math.min(20, Number.isFinite(repeat) ? repeat : 1)) * 3;
  tex.repeat.set(r, r);
  tex.anisotropy = 4;
  return tex;
}
