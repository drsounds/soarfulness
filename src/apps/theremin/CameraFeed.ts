export type CameraProblem = "denied" | "missing" | "busy" | "insecure" | "failed";

export class CameraError extends Error {
  constructor(
    readonly problem: CameraProblem,
    cause?: unknown,
  ) {
    super(`Camera: ${problem}`, { cause });
  }
}

function problemOf(e: unknown): CameraProblem {
  const name = (e as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

/** The device's camera, playing into a <video> that is never added to the page. */
export class CameraFeed {
  readonly video: HTMLVideoElement;
  /** Selfie cameras are shown mirrored, like looking in a mirror. */
  readonly mirrored: boolean;

  private constructor(
    private readonly stream: MediaStream,
    video: HTMLVideoElement,
    mirrored: boolean,
  ) {
    this.video = video;
    this.mirrored = mirrored;
  }

  static async open(facing: "user" | "environment"): Promise<CameraFeed> {
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("insecure");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
      });
    } catch (e) {
      throw new CameraError(problemOf(e), e);
    }
    const video = document.createElement("video");
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    try {
      await video.play();
    } catch (e) {
      for (const t of stream.getTracks()) t.stop();
      throw new CameraError("failed", e);
    }
    // Laptop webcams don't say which way they face; they face you.
    const actual = stream.getVideoTracks()[0]?.getSettings().facingMode;
    return new CameraFeed(stream, video, actual !== "environment");
  }

  /** False once the user revokes the permission or unplugs the camera. */
  get live(): boolean {
    return this.stream.getVideoTracks().some((t) => t.readyState === "live");
  }

  close() {
    for (const t of this.stream.getTracks()) t.stop();
    this.video.srcObject = null;
  }
}
