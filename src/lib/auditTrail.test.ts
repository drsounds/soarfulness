import { describe, expect, test } from "bun:test";
import { MAX_AUDIT_ENTRIES, buildAuditTrailFile, type AuditEntry } from "./auditTrail";
import { createMemoryAuditBackend } from "./auditTrailIdb";
import { AuditTrailStore } from "./auditTrailStore";

const entry = (
  id: string,
  savedAt: string,
  data: Record<string, unknown> = { id },
): AuditEntry => ({
  id,
  savedAt,
  reason: "automatic",
  data,
});

describe("audit trail", () => {
  test("records changed snapshots and skips unchanged automatic ones", async () => {
    const store = new AuditTrailStore(createMemoryAuditBackend());
    await store.ready;
    expect(store.record({ setting: 1 }, "automatic")).not.toBeNull();
    const before = store.getEntries();
    expect(store.record({ setting: 1 }, "automatic")).toBeNull();
    expect(store.getEntries()).toBe(before);
    store.record({ setting: 2 }, "automatic");
    expect(store.getEntries()).toHaveLength(2);
  });

  test("compares against stored history after a reload", async () => {
    const backend = createMemoryAuditBackend([entry("a", "2026-01-01T00:00:00.000Z", { s: 1 })]);
    const store = new AuditTrailStore(backend);
    await store.ready;
    expect(store.record({ s: 1 }, "automatic")).toBeNull();
    expect(store.record({ s: 2 }, "automatic")).not.toBeNull();
  });

  test("forces event snapshots and supports naming and exporting history", async () => {
    const backend = createMemoryAuditBackend();
    const store = new AuditTrailStore(backend);
    await store.ready;
    const first = store.record({ setting: 1 }, "share")!;
    store.record({ setting: 1 }, "export", { force: true });
    store.rename(first.id, "  Sunset  ");
    const file = buildAuditTrailFile(store.getEntries());

    expect(store.getEntries()).toHaveLength(2);
    expect(store.getEntries()[0].name).toBe("Sunset");
    expect(backend.records.get(first.id)?.name).toBe("Sunset");
    expect(file.app).toBe("aquafulness-audit-trail");
    expect(file.entries).toEqual(store.getEntries());
  });

  test("writes only the new entry and drops the oldest past the cap", async () => {
    const backend = createMemoryAuditBackend();
    const writes: [number, number][] = [];
    const write = backend.write;
    backend.write = (put, remove) => {
      writes.push([put.length, remove.length]);
      write(put, remove);
    };
    const store = new AuditTrailStore(backend);
    await store.ready;
    writes.length = 0;
    for (let i = 0; i < MAX_AUDIT_ENTRIES + 5; i++) store.record({ i }, "automatic");

    expect(store.getEntries()).toHaveLength(MAX_AUDIT_ENTRIES);
    expect(store.getEntries()[0].data).toEqual({ i: 5 });
    expect(backend.records.size).toBe(MAX_AUDIT_ENTRIES);
    expect(writes.every(([put]) => put === 1)).toBe(true);
  });

  test("merges snapshots taken before stored history finished loading", async () => {
    const backend = createMemoryAuditBackend([entry("old", "2026-01-01T00:00:00.000Z")]);
    const store = new AuditTrailStore(backend);
    const listener = { calls: 0 };
    store.subscribe(() => listener.calls++);
    const early = store.record({ session: true }, "session", { force: true })!;
    await store.ready;

    expect(store.getEntries().map((e) => e.id)).toEqual(["old", early.id]);
    expect(backend.records.has(early.id)).toBe(true);
    expect(listener.calls).toBeGreaterThanOrEqual(2);
  });
});
