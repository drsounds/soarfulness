// Audit trail ("state history"): full-state snapshots taken automatically
// every few seconds and on events (session start, resume, share, export),
// so an earlier state can be restored or exported.
//
// This file holds the shared types and pure helpers. The live list, its
// change detection and its storage are in AuditTrailStore
// (auditTrailStore.ts); the IndexedDB backend is in auditTrailIdb.ts.

export type AuditReason = "automatic" | "session" | "share" | "export" | "resume";

export type AuditEntry = {
  id: string;
  savedAt: string;
  reason: AuditReason;
  name?: string;
  data: Record<string, unknown>;
};

export type AuditTrailFile = {
  app: "aquafulness-audit-trail";
  version: 1;
  exportedAt: string;
  entries: AuditEntry[];
};

// The old storage: the whole trail as one JSON array in localStorage. It is
// only read now, once, to move existing history into IndexedDB.
export const LEGACY_AUDIT_STORAGE_KEY = "aquafulness:audit-trail:v1";
export const MAX_AUDIT_ENTRIES = 300;

export function isAuditEntry(value: unknown): value is AuditEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.savedAt === "string" &&
    typeof entry.reason === "string" &&
    ["automatic", "session", "share", "export", "resume"].includes(entry.reason) &&
    !!entry.data &&
    typeof entry.data === "object" &&
    !Array.isArray(entry.data)
  );
}

// Oldest first. Ids start with Date.now(), so they break savedAt ties.
export function sortAuditEntries(entries: AuditEntry[]): AuditEntry[] {
  return [...entries].sort(
    (a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id),
  );
}

export function buildAuditTrailFile(entries: AuditEntry[]): AuditTrailFile {
  return {
    app: "aquafulness-audit-trail",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}
