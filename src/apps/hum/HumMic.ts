export type MicProblem = "denied" | "missing" | "busy" | "insecure" | "failed";

export class MicError extends Error {
  constructor(
    readonly problem: MicProblem,
    cause?: unknown,
  ) {
    super(`Microphone: ${problem}`, { cause });
  }
}

function problemOf(e: unknown): MicProblem {
  const name = (e as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

/** The microphone: the sound of this moment for the pitch, and recordings of whole phrases. */
export class HumMic {
  private readonly source: MediaStreamAudioSourceNode;
  private readonly analyser: AnalyserNode;
  private readonly silent: GainNode;
  private readonly data: Float32Array<ArrayBuffer>;
  private recorder: MediaRecorder | null = null;

  private constructor(
    private readonly ctx: AudioContext,
    private readonly stream: MediaStream,
  ) {
    this.source = ctx.createMediaStreamSource(stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    // Some browsers only run what leads to the speakers.
    this.silent = ctx.createGain();
    this.silent.gain.value = 0;
    this.source.connect(this.analyser).connect(this.silent).connect(ctx.destination);
    this.data = new Float32Array(this.analyser.fftSize);
  }

  /** `cancelEcho`: leaves out what this device's speakers play. */
  static async open(ctx: AudioContext, cancelEcho: boolean): Promise<HumMic> {
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError("insecure");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        // Noise suppression takes a long hummed note for noise and fades it out.
        audio: { echoCancellation: cancelEcho, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      throw new MicError(problemOf(e), e);
    }
    try {
      return new HumMic(ctx, stream);
    } catch (e) {
      for (const t of stream.getTracks()) t.stop();
      throw new MicError("failed", e);
    }
  }

  get live(): boolean {
    return this.stream.getAudioTracks().some((t) => t.readyState === "live");
  }

  get sampleRate(): number {
    return this.ctx.sampleRate;
  }

  /** The latest 60 ms or so. */
  read(): Float32Array {
    this.analyser.getFloatTimeDomainData(this.data);
    return this.data.subarray(this.data.length - Math.round(this.ctx.sampleRate * 0.06));
  }

  startRecording() {
    this.recorder = new MediaRecorder(this.stream, { audioBitsPerSecond: 128_000 });
    this.recorder.start();
  }

  /** Ends the recording and gives its sound, or null when nothing was being recorded. */
  async stopRecording(): Promise<AudioBuffer | null> {
    const { recorder } = this;
    this.recorder = null;
    if (!recorder || recorder.state === "inactive") return null;
    const blob = await new Promise<Blob>((resolve, reject) => {
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType }));
      recorder.onerror = reject;
      recorder.stop();
    });
    return this.ctx.decodeAudioData(await blob.arrayBuffer());
  }

  close() {
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = null;
    this.source.disconnect();
    this.analyser.disconnect();
    this.silent.disconnect();
    for (const t of this.stream.getTracks()) t.stop();
  }
}
