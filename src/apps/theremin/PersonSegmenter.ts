import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import * as THREE from "three";
import modelAssetPath from "./models/selfie_segmenter.tflite?url";
import { startTask, VISION_FILES } from "./visionFiles";

/** The model's own input size. Feeding it that size keeps the mask small and quick to read back. */
const SIZE = 256;
/** How much of the new mask counts each time; the rest is the last one, which calms the edge. */
const FOLLOW = 0.6;

/** Finds the person in the camera picture (MediaPipe's selfie model), as a mask texture. */
export class PersonSegmenter {
  /** Red channel: 1 = person. Rows run from the top of the picture. */
  readonly mask: THREE.DataTexture;
  /** False until there is a mask for the picture from the camera now open. */
  fresh = false;
  private readonly pixels = new Uint8Array(SIZE * SIZE);
  private readonly input: CanvasRenderingContext2D;
  private lastTimestamp = 0;

  private constructor(private readonly segmenter: ImageSegmenter) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    this.input = canvas.getContext("2d")!;
    this.mask = new THREE.DataTexture(this.pixels, SIZE, SIZE, THREE.RedFormat);
    this.mask.minFilter = this.mask.magFilter = THREE.LinearFilter;
  }

  static async create(): Promise<PersonSegmenter> {
    const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
    return new PersonSegmenter(
      await startTask((delegate) =>
        ImageSegmenter.createFromOptions(VISION_FILES, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: "VIDEO",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        }),
      ),
    );
  }

  update(video: HTMLVideoElement) {
    this.input.drawImage(video, 0, 0, SIZE, SIZE);
    this.lastTimestamp = Math.max(this.lastTimestamp + 1, Math.round(performance.now()));
    this.segmenter.segmentForVideo(this.input.canvas, this.lastTimestamp, (result) => {
      const person = result.confidenceMasks?.[0]?.getAsFloat32Array();
      if (!person || person.length !== this.pixels.length) return;
      const follow = this.fresh ? FOLLOW : 1;
      for (let i = 0; i < person.length; i++)
        this.pixels[i] += (person[i] * 255 - this.pixels[i]) * follow;
      this.fresh = true;
      this.mask.needsUpdate = true;
    });
  }

  dispose() {
    this.segmenter.close();
    this.mask.dispose();
  }
}
