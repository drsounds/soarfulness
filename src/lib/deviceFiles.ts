import { Capacitor, registerPlugin } from "@capacitor/core";

// Saving a file to / picking a file from the user's device, in a browser and
// inside the Android app alike. The browser path is the usual blob <a
// download> + <input type="file">. Neither works in the app's WebView: it
// has no download handler, so a blob download silently does nothing, and
// its file chooser filters on the input's accept list, where ".json" isn't a
// MIME type and most file providers label .json files
// application/octet-stream — so they show up greyed out. Inside the app the
// native DeviceFilesPlugin (android/.../DeviceFilesPlugin.java) opens
// Android's own "save as" / "open" document pickers instead.
export interface DeviceFilesPlugin {
  /** Resolves saved: false when the user backs out of the picker. */
  saveFile(options: {
    filename: string;
    mimeType: string;
    data: string;
    encoding: "utf8" | "base64";
  }): Promise<{ saved: boolean }>;
  /**
   * Appends base64 `data` to a temp file in the app's cache (a new one when
   * no id is given). Missing from APKs older than the chunked save.
   */
  appendToTempFile(options: { id?: string; data: string }): Promise<{ id: string }>;
  /**
   * Opens the "save as" picker and copies the temp file there; the temp
   * file is deleted either way. Resolves saved: false when cancelled.
   */
  saveTempFile(options: { id: string; filename: string; mimeType: string }): Promise<{
    saved: boolean;
  }>;
  discardTempFile(options: { id: string }): Promise<void>;
  /** Resolves with no data when the user backs out of the picker. */
  /**
   * Rejects with code "TOO_LARGE" when maxBytes is given and the file is
   * bigger (APKs older than that option ignore it and read the whole file).
   */
  openFile(options: {
    mimeTypes?: string[];
    encoding: "utf8" | "base64";
    maxBytes?: number;
  }): Promise<{
    name?: string;
    mimeType?: string;
    data?: string;
  }>;
}

export const DeviceFiles = registerPlugin<DeviceFilesPlugin>("DeviceFiles");

// Older APKs (still running this web code via live updates) don't have the
// plugin, so they keep the browser path.
function hasDeviceFiles() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("DeviceFiles");
}

function isTextType(mimeType: string) {
  return mimeType.startsWith("text/") || mimeType === "application/json";
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Bytes per appendToTempFile call (a multiple of 3, so each chunk's base64
// has no padding in the middle of the file). Keeps every bridge message
// well under a megabyte however big the file is.
export const SAVE_CHUNK_BYTES = 3 * 128 * 1024;

// The largest `data` the one-shot saveFile fallback may send. On APKs
// without the chunked methods, Capacitor writes a pending picker call's
// options into the activity's saved state twice (once itself, once through
// the plugin's default saveInstanceState), and a Parcel stores strings as
// UTF-16: about 4 bytes per character in a Bundle Android caps at ~1 MB,
// shared with the rest of the activity's state. Anything bigger crashed the
// app with TransactionTooLargeException as soon as the picker covered it.
export const LEGACY_SAVE_MAX_CHARS = 150_000;

// Rejection code when a file is too big to save safely on an APK that
// predates the chunked save: only installing a newer APK fixes that.
export const APP_UPDATE_REQUIRED = "APP_UPDATE_REQUIRED";

export function isAppUpdateRequired(err: unknown) {
  return (err as { code?: unknown } | null)?.code === APP_UPDATE_REQUIRED;
}

function isUnimplemented(err: unknown) {
  return (err as { code?: unknown } | null)?.code === "UNIMPLEMENTED";
}

// The native half of saveFileToDevice. Streams the file into a temp file in
// chunks, then opens the picker with only the temp file's id. Sending the
// whole file with the picker call (saveFile) crashed the app on big files
// such as EXPORTERA ALLA SPARADE: Capacitor saves a pending picker call's
// options in the activity's instance state, and Android kills the app with
// TransactionTooLargeException once that passes ~1 MB. saveFile is kept as a
// fallback for APKs that don't have the chunked methods yet.
export async function saveFileWithPlugin(
  plugin: DeviceFilesPlugin,
  filename: string,
  blob: Blob,
  chunkBytes = SAVE_CHUNK_BYTES,
): Promise<boolean> {
  // Without parameters (some engines add ";charset=utf-8"): the picker
  // matches on the bare type.
  const mimeType = blob.type.split(";")[0].trim() || "application/octet-stream";
  let id: string | undefined;
  try {
    // At least one call, so an empty file still gets a temp file.
    for (let offset = 0; offset === 0 || offset < blob.size; offset += chunkBytes) {
      const data = await blobToBase64(blob.slice(offset, offset + chunkBytes));
      ({ id } = await plugin.appendToTempFile({ id, data }));
    }
  } catch (err) {
    if (id) void plugin.discardTempFile({ id }).catch(() => {});
    if (!isUnimplemented(err) || id) throw err;
    const text = isTextType(mimeType);
    const data = text ? await blob.text() : await blobToBase64(blob);
    // Refuse rather than crash: the old APK would be killed with
    // TransactionTooLargeException once the picker opens.
    if (data.length > LEGACY_SAVE_MAX_CHARS) {
      throw Object.assign(new Error("File too large for this app version"), {
        code: APP_UPDATE_REQUIRED,
      });
    }
    const { saved } = await plugin.saveFile({
      filename,
      mimeType,
      data,
      encoding: text ? "utf8" : "base64",
    });
    return saved;
  }
  const { saved } = await plugin.saveTempFile({ id: id!, filename, mimeType });
  return saved;
}

// Saves `blob` as `filename`. Resolves false if the user cancelled the
// app's save picker (a browser download can't report that); rejects if the
// file couldn't be written.
export async function saveFileToDevice(filename: string, blob: Blob): Promise<boolean> {
  if (hasDeviceFiles()) return saveFileWithPlugin(DeviceFiles, filename, blob);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked a tick later: some browsers start the download asynchronously
  // and fail it if the URL is already gone.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// Opens a file picker and hands the chosen file to `onFile`. `accept` is an
// <input accept> list for browsers; inside the app any file can be picked
// (and is validated by whoever reads it), for the labelling reason above.
export function pickFileFromDevice(
  accept: string,
  onFile: (file: File) => void,
  {
    binary = false,
    maxBytes,
    onError,
  }: { binary?: boolean; maxBytes?: number; onError?: (err: unknown) => void } = {},
) {
  if (hasDeviceFiles()) {
    DeviceFiles.openFile({ encoding: binary ? "base64" : "utf8", maxBytes })
      .then((r) => {
        if (r.data === undefined) return;
        const type = r.mimeType || "application/octet-stream";
        const content = binary ? base64ToBytes(r.data) : r.data;
        onFile(new File([content], r.name || "file", { type }));
      })
      .catch((err) => {
        console.error("Opening file failed", err);
        onError?.(err);
      });
    return;
  }
  // Briefly attached to the DOM (hidden) since some browsers refuse to show
  // the picker for a detached element's click().
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.style.display = "none";
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onFile(file);
    input.remove();
  };
  document.body.appendChild(input);
  input.click();
}
