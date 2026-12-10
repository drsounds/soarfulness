export type CollisionSettings = {
  collisionOn: boolean;
  collisionDebug: boolean;
};

export const COLLISION_DEFAULTS: CollisionSettings = {
  collisionOn: false,
  collisionDebug: false,
};

export const COLLISION_SETTING_KEYS = Object.keys(
  COLLISION_DEFAULTS,
) as (keyof CollisionSettings)[];
