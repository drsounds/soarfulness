import { useState } from "react";
import { pickFileFromDevice } from "@/lib/deviceFiles";
import { addSample, MAX_SAMPLE_BYTES } from "./sampleStore";

export type UploadStatus = "idle" | "busy" | "trimmed" | "failed" | "tooLarge";

/** Picks a sound file from the device and adds it to the library. */
export function useSampleUpload() {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const fail = (e: unknown) =>
    setStatus((e as { code?: string } | null)?.code === "TOO_LARGE" ? "tooLarge" : "failed");
  const upload = () =>
    pickFileFromDevice(
      "audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aac",
      (file) => {
        if (file.size > MAX_SAMPLE_BYTES) return setStatus("tooLarge");
        setStatus("busy");
        addSample(file).then(
          ({ trimmed }) => setStatus(trimmed ? "trimmed" : "idle"),
          (e) => {
            console.error("[synth] the sound could not be added", e);
            fail(e);
          },
        );
      },
      { binary: true, maxBytes: MAX_SAMPLE_BYTES, onError: fail },
    );
  return { upload, status };
}
