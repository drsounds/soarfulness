import { describe, expect, test } from "bun:test";
import type { LiveUpdateState } from "@/lib/liveUpdate";
import {
  errorMessage,
  formatBuiltAt,
  formatBytes,
  progressFraction,
  progressText,
  shortVersion,
  statusText,
} from "./liveUpdateStatus";

const base: LiveUpdateState = {
  url: "https://soarfulness.app.spacify.se",
  current: "",
  pending: "",
  bundled: "abc",
  trial: false,
};
const at = () => "12:40";

describe("live update status", () => {
  test("progress fraction", () => {
    expect(progressFraction(null)).toBeNull();
    const p = { doneFiles: 0, totalFiles: 0, doneBytes: 0, totalBytes: 0 };
    expect(progressFraction({ ...p, phase: "checking" })).toBeNull();
    expect(progressFraction({ ...p, phase: "downloading", doneBytes: 50, totalBytes: 200 })).toBe(
      0.25,
    );
    expect(progressFraction({ ...p, phase: "downloading", doneFiles: 3, totalFiles: 4 })).toBe(
      0.75,
    );
    expect(progressFraction({ ...p, phase: "downloading", doneBytes: 500, totalBytes: 200 })).toBe(
      1,
    );
    expect(progressFraction({ ...p, phase: "finishing" })).toBe(1);
  });

  test("progress text", () => {
    expect(progressText(undefined).key).toBe("progress.checking");
    expect(
      progressText({
        phase: "downloading",
        doneFiles: 1,
        totalFiles: 9,
        doneBytes: 1024 * 1024,
        totalBytes: 3 * 1024 * 1024,
      }),
    ).toEqual({ key: "progress.downloadingBytes", params: { done: "1.0 MB", total: "3.0 MB" } });
    expect(
      progressText({
        phase: "downloading",
        doneFiles: 1,
        totalFiles: 9,
        doneBytes: 0,
        totalBytes: 0,
      }),
    ).toEqual({ key: "progress.downloadingFiles", params: { done: 1, total: 9 } });
  });

  test("bytes, versions, dates", () => {
    expect(formatBytes(0)).toBe("0 kB");
    expect(formatBytes(100)).toBe("1 kB");
    expect(formatBytes(820 * 1024)).toBe("820 kB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(shortVersion("0123456789abcdef")).toBe("01234567");
    expect(shortVersion(undefined)).toBe("");
    expect(formatBuiltAt("")).toBe("");
    expect(formatBuiltAt("not a date")).toBe("");
    expect(formatBuiltAt("2026-12-07T12:00:00Z", "en-GB")).not.toBe("");
  });

  test("the button's own result wins over the last automatic check", () => {
    const s = { ...base, lastCheckAt: 1, lastStatus: "error" as const, lastError: "offline" };
    expect(statusText(s, { kind: "upToDate" }, at)).toEqual({ key: "status.upToDate" });
    expect(statusText(s, { kind: "checking" }, at)).toBeNull();
    expect(statusText(s, { kind: "error", message: "HTTP 500" }, at)).toEqual({
      key: "status.error",
      params: { message: "HTTP 500" },
    });
  });

  test("last automatic check", () => {
    expect(statusText(base, { kind: "idle" }, at)).toBeNull(); // never checked / old APK
    expect(
      statusText({ ...base, lastCheckAt: 1, lastStatus: "up-to-date" }, { kind: "idle" }, at),
    ).toEqual({
      key: "status.lastOk",
      params: { time: "12:40" },
    });
    expect(
      statusText(
        { ...base, lastCheckAt: 1, lastStatus: "error", lastError: "HTTP 404" },
        { kind: "idle" },
        at,
      ),
    ).toEqual({ key: "status.lastError", params: { time: "12:40", message: "HTTP 404" } });
  });

  test("error messages", () => {
    expect(errorMessage(new Error("HTTP 503 for x"))).toBe("HTTP 503 for x");
    expect(errorMessage({ message: "Not enough free space" })).toBe("Not enough free space");
    expect(errorMessage(undefined)).toBe("unknown error");
  });
});
