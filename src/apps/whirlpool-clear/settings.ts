// VIRVELFRIZON settings: this app's slice of the persisted settings
// snapshot. Its rows sit with the whirlpool's own (TORNADO) in the settings
// panel.

export type WhirlpoolClearSettings = {
  // Move scene objects and decorations out of the whirlpool's radius while
  // it is on (bounding boxes, not collision geometry).
  whirlpoolClearOn: boolean;
  // Extra room (m) kept between the whirlpool's radius and the objects.
  whirlpoolClearMargin: number;
};

export const WHIRLPOOL_CLEAR_DEFAULTS: WhirlpoolClearSettings = {
  whirlpoolClearOn: true,
  whirlpoolClearMargin: 2,
};

export const WHIRLPOOL_CLEAR_SETTING_KEYS = Object.keys(
  WHIRLPOOL_CLEAR_DEFAULTS,
) as (keyof WhirlpoolClearSettings)[];
