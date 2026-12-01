import { afterEach, describe, expect, test } from "bun:test";
import {
  addAuditSnapshot,
  buildAuditTrailFile,
  loadAuditTrail,
  nameAuditEntry,
  type AuditEntry,
} from "./auditTrail";

const originalWindow = globalThis.window;
afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
});

describe("audit trail", () => {
  test("records changed snapshots and avoids duplicate automatic entries", () => {
    const first = addAuditSnapshot([], { setting: 1 }, "automatic", {
      savedAt: "2026-01-01T00:00:00.000Z",
    });

    expect(addAuditSnapshot(first, { setting: 1 }, "automatic")).toBe(first);
    expect(addAuditSnapshot(first, { setting: 2 }, "automatic")).toHaveLength(2);
  });

  test("forces event snapshots and supports naming and exporting history", () => {
    const first = addAuditSnapshot([], { setting: 1 }, "share");
    const forced = addAuditSnapshot(first, { setting: 1 }, "export", { force: true });
    const named = nameAuditEntry(forced, forced[0].id, "  Sunset  ");
    const file = buildAuditTrailFile(named);

    expect(named[0].name).toBe("Sunset");
    expect(file.app).toBe("aquafulness-audit-trail");
    expect(file.entries).toEqual(named);
  });

  test("persists local history and loads only valid entries", () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => store.set(key, value),
        },
      },
    });
    const entry: AuditEntry = {
      id: "one",
      savedAt: "2026-01-01T00:00:00.000Z",
      reason: "session",
      data: { setting: true },
    };

    const saved = addAuditSnapshot([], entry.data, entry.reason, {
      force: true,
      savedAt: entry.savedAt,
    });
    expect(loadAuditTrail()).toEqual(saved);
    store.set("aquafulness:audit-trail:v1", JSON.stringify([entry, { invalid: true }]));

    expect(loadAuditTrail()).toEqual([entry]);
  });
});
