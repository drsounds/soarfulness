import { describe, expect, test } from "bun:test";
import { formatBuildAge } from "./buildInfo";

describe("build info", () => {
  test("formats build age relative to the current time", () => {
    expect(formatBuildAge("2026-01-01T12:00:00.000Z", Date.parse("2026-01-01T12:02:00.000Z"))).toBe(
      "2 minutes ago",
    );
  });
});
