// KARTA mini map geometry: how the top-down map image is placed inside the
// small main-view window so the player sits at its center. Pure math (no
// DOM, no three.js) so it is unit tested on its own.

import { yawToMapRotation, type MapFrame, type XZ } from "./mapFrame";

export type MiniMapView = {
  /** CSS px per world metre. */
  pxPerM: number;
  /** Size of the map image layer in CSS px. */
  layerW: number;
  layerH: number;
  /** CSS transform of the image layer (transform-origin 0 0). */
  layerTransform: string;
  /** Map rotation in radians, clockwise (0 = north up). */
  mapRotation: number;
  /** Rotation of the player arrow at the center, radians clockwise. */
  arrowRotation: number;
  /** Where the N marker goes, as a unit vector from the center (screen, y down). */
  north: { x: number; y: number };
};

/**
 * Place the map for a window `sizePx` across that shows `rangeM` metres from
 * the player to its edge. North up (default): the map stays still and the
 * arrow turns. Heading up: the map turns by the player's yaw so the way
 * they look is always up.
 */
export function miniMapView(
  frame: MapFrame,
  player: XZ & { yaw: number },
  sizePx: number,
  rangeM: number,
  headingUp: boolean,
): MiniMapView {
  const pxPerM = sizePx / 2 / Math.max(1e-3, rangeM);
  const layerW = frame.width * pxPerM;
  const layerH = frame.height * pxPerM;
  const px = (player.x - frame.minX) * pxPerM;
  const pz = (player.z - frame.minZ) * pxPerM;
  const arrow = yawToMapRotation(player.yaw);
  // Turning the map by -arrow brings the arrow to straight up.
  const mapRotation = headingUp ? -arrow : 0;
  const c = sizePx / 2;
  const f = (n: number) => +n.toFixed(3);
  return {
    pxPerM,
    layerW,
    layerH,
    layerTransform: `translate(${f(c)}px, ${f(c)}px) rotate(${f(mapRotation)}rad) translate(${f(-px)}px, ${f(-pz)}px)`,
    mapRotation,
    arrowRotation: headingUp ? 0 : arrow,
    north: { x: Math.sin(mapRotation), y: -Math.cos(mapRotation) },
  };
}
