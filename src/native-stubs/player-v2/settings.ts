import type { PlayerV2Settings, PlayerV2SuitPattern } from "@/apps/player-v2/settings";

// Native build stand-in: no settings at all (the keys never reach storage,
// presets or links from this build).
export type { PlayerV2Settings, PlayerV2SuitPattern };
export const PLAYER_V2_SUIT_PATTERNS: readonly PlayerV2SuitPattern[] = [];
export const PLAYER_V2_DEFAULTS = {} as PlayerV2Settings;
export const PLAYER_V2_SETTING_KEYS: (keyof PlayerV2Settings)[] = [];
export const PLAYER_V2_NORMALIZERS = {};
