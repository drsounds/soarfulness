// BLÄNDARE: turns the lens settings into the depth-of-field pass's numbers
// (three's BokehPass: blur = clamp((depth - focus) * aperture, ±maxblur),
// in screen widths).

/** Focus used in first person with "auto" focus (nothing to aim at). */
export const FIRST_PERSON_FOCUS = 10;

/**
 * Pass `aperture` for an f-number and focus distance. Scaled by the focus so
 * a background twice as far as the focus blurs the same at any distance,
 * like a real lens: at f/2 that is about 1% of the screen width.
 */
export function bokehAperture(fNumber: number, focus: number): number {
  if (!(fNumber > 0) || !(focus > 0)) return 0;
  return 0.02 / (fNumber * focus);
}

/** Depth-of-field numbers for the main camera, or null when it is off. */
export function depthOfField(
  fNumber: number,
  focusSetting: number,
  bather: number,
  maxBlurPct: number,
): { focus: number; aperture: number; maxblur: number } | null {
  if (!(fNumber > 0)) return null;
  const focus = focusSetting > 0 ? focusSetting : bather > 0 ? bather : FIRST_PERSON_FOCUS;
  const maxblur = Math.max(0, maxBlurPct) / 100;
  if (maxblur <= 0) return null;
  return { focus, aperture: bokehAperture(fNumber, focus), maxblur };
}
