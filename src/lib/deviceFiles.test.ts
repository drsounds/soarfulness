import { describe, expect, test } from "bun:test";
import {
  LEGACY_SAVE_MAX_CHARS,
  isAppUpdateRequired,
  saveFileWithPlugin,
  type DeviceFilesPlugin,
} from "./deviceFiles";

// An in-memory stand-in for the native DeviceFilesPlugin's temp-file methods.
function fakePlugin(opts: { chunked?: boolean; pick?: boolean; failOnChunk?: number } = {}) {
  const { chunked = true, pick = true, failOnChunk } = opts;
  const files = new Map<string, Uint8Array[]>();
  const calls: { method: string; bytes: number }[] = [];
  const saved: { filename: string; mimeType: string; bytes: Uint8Array }[] = [];
  let next = 0;
  const unimplemented = () =>
    Promise.reject(Object.assign(new Error("not implemented"), { code: "UNIMPLEMENTED" }));
  const plugin: DeviceFilesPlugin = {
    async saveFile({ filename, mimeType, data, encoding }) {
      calls.push({ method: "saveFile", bytes: data.length });
      const bytes =
        encoding === "base64"
          ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
          : new TextEncoder().encode(data);
      if (pick) saved.push({ filename, mimeType, bytes });
      return { saved: pick };
    },
    appendToTempFile({ id, data }) {
      if (!chunked) return unimplemented();
      calls.push({ method: "appendToTempFile", bytes: data.length });
      if (failOnChunk !== undefined && calls.length - 1 === failOnChunk) {
        return Promise.reject(new Error("disk full"));
      }
      const key = id ?? `tmp-${next++}`;
      if (id && !files.has(id)) return Promise.reject(new Error("unknown id"));
      const parts = files.get(key) ?? [];
      parts.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      files.set(key, parts);
      return Promise.resolve({ id: key });
    },
    async saveTempFile({ id, filename, mimeType }) {
      calls.push({ method: "saveTempFile", bytes: 0 });
      const parts = files.get(id)!;
      files.delete(id);
      if (!pick) return { saved: false };
      const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let o = 0;
      for (const p of parts) {
        bytes.set(p, o);
        o += p.length;
      }
      saved.push({ filename, mimeType, bytes });
      return { saved: true };
    },
    async discardTempFile({ id }) {
      calls.push({ method: "discardTempFile", bytes: 0 });
      files.delete(id);
    },
    openFile: unimplemented,
  };
  return { plugin, calls, saved, files };
}

describe("saveFileWithPlugin", () => {
  // Multi-byte characters everywhere, so chunk boundaries fall inside them.
  const json = JSON.stringify({
    states: Array.from({ length: 500 }, (_, i) => `tillstånd ${i} 🌊 ÅÄÖ`),
  });
  const blob = new Blob([json], { type: "application/json" });

  test("streams a big file in small chunks and saves the exact bytes", async () => {
    const { plugin, calls, saved, files } = fakePlugin();
    expect(await saveFileWithPlugin(plugin, "all.json", blob, 999)).toBe(true);

    const chunks = calls.filter((c) => c.method === "appendToTempFile");
    expect(chunks.length).toBe(Math.ceil(blob.size / 999));
    // No bridge message carries much more than one chunk.
    for (const c of chunks) expect(c.bytes).toBeLessThanOrEqual(Math.ceil(999 / 3) * 4);
    expect(calls.at(-1)?.method).toBe("saveTempFile");
    expect(calls.some((c) => c.method === "saveFile")).toBe(false);

    expect(saved).toHaveLength(1);
    expect(saved[0].filename).toBe("all.json");
    expect(saved[0].mimeType).toBe("application/json");
    expect(new TextDecoder().decode(saved[0].bytes)).toBe(json);
    expect(files.size).toBe(0);
  });

  test("an empty file still opens the picker", async () => {
    const { plugin, saved } = fakePlugin();
    expect(
      await saveFileWithPlugin(plugin, "empty.json", new Blob([], { type: "application/json" })),
    ).toBe(true);
    expect(saved[0].bytes.length).toBe(0);
  });

  test("resolves false when the picker is cancelled", async () => {
    const { plugin, files } = fakePlugin({ pick: false });
    expect(await saveFileWithPlugin(plugin, "all.json", blob, 999)).toBe(false);
    expect(files.size).toBe(0);
  });

  test("rejects and discards the temp file when a chunk fails", async () => {
    const { plugin, calls, files } = fakePlugin({ failOnChunk: 3 });
    await expect(saveFileWithPlugin(plugin, "all.json", blob, 999)).rejects.toThrow("disk full");
    expect(calls.some((c) => c.method === "saveTempFile")).toBe(false);
    expect(calls.some((c) => c.method === "discardTempFile")).toBe(true);
    expect(files.size).toBe(0);
  });

  test("falls back to the one-shot saveFile on older APKs", async () => {
    const { plugin, calls, saved } = fakePlugin({ chunked: false });
    expect(await saveFileWithPlugin(plugin, "all.json", blob, 999)).toBe(true);
    expect(calls.map((c) => c.method)).toEqual(["saveFile"]);
    expect(new TextDecoder().decode(saved[0].bytes)).toBe(json);
  });

  test("older APKs refuse a file too big for one call instead of crashing", async () => {
    const { plugin, calls } = fakePlugin({ chunked: false });
    const big = new Blob(["x".repeat(LEGACY_SAVE_MAX_CHARS + 1)], { type: "application/json" });
    const err = await saveFileWithPlugin(plugin, "all.json", big).catch((e) => e);
    expect(isAppUpdateRequired(err)).toBe(true);
    expect(calls.some((c) => c.method === "saveFile")).toBe(false);
  });
});
