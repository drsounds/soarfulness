import * as THREE from "three";
import type { BodyPose } from "@/apps/player-v2/animation";

// Native build stand-in: the player wears the suit, belt and harness with no
// astral body inside them. Same surface as the web AstralBody, doing nothing.
export class AstralBody {
  readonly group = new THREE.Group();
  applyPose(_pose: BodyPose) {}
  update(_time: number, _color: string, _opacity: number, _glow: number) {}
  setWater(_waterY: number, _eyeAbove: boolean, _waterColor: THREE.Color) {}
  dispose() {}
}
