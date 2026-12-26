import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

// MediaPipe's WebAssembly, bundled with the app instead of loaded from a CDN: the Android app and
// the installed PWA must track hands offline.
export const VISION_FILES = { wasmLoaderPath, wasmBinaryPath };

let queue: Promise<unknown> = Promise.resolve();

/**
 * Starts MediaPipe tasks one after the other (its loader passes the module through a global, so two
 * at once would trip over each other), on the GPU when it can and on the CPU otherwise.
 */
export function startTask<T>(create: (delegate: "GPU" | "CPU") => Promise<T>): Promise<T> {
  const started = queue.then(() =>
    create("GPU").catch((e) => {
      console.warn("[theremin] no GPU delegate, using the CPU", e);
      return create("CPU");
    }),
  );
  queue = started.catch(() => {});
  return started;
}
