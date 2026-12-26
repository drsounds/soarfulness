export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Moves an AudioParam smoothly (no clicks). Skips work when the target hasn't changed. */
export function glide(param: AudioParam, value: number, ctx: BaseAudioContext, tau = 0.015) {
  const p = param as AudioParam & { __target?: number };
  if (p.__target === value) return;
  p.__target = value;
  param.setTargetAtTime(value, ctx.currentTime, tau);
}
