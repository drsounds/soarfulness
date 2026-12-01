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

const STORAGE_KEY = "aquafulness:audit-trail:v1";
const MAX_ENTRIES = 300;

function isAuditEntry(value: unknown): value is AuditEntry {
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

export function loadAuditTrail(): AuditEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const entries: unknown = JSON.parse(raw);
    return Array.isArray(entries) ? entries.filter(isAuditEntry).slice(-MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

function persistAuditTrail(entries: AuditEntry[]): AuditEntry[] {
  if (typeof window === "undefined") return entries;
  let retained = entries.slice(-MAX_ENTRIES);
  while (retained.length > 0) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(retained));
      return retained;
    } catch {
      retained = retained.slice(Math.ceil(retained.length / 2));
    }
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, "[]");
  } catch {
    // Storage can be disabled or full; keep the in-memory history usable.
  }
  return [];
}

export function addAuditSnapshot(
  entries: AuditEntry[],
  data: Record<string, unknown>,
  reason: AuditReason,
  { force = false, savedAt = new Date().toISOString() }: { force?: boolean; savedAt?: string } = {},
): AuditEntry[] {
  if (!force && entries.length > 0) {
    try {
      if (JSON.stringify(entries[entries.length - 1].data) === JSON.stringify(data)) return entries;
    } catch {
      return entries;
    }
  }
  const next = [
    ...entries,
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      savedAt,
      reason,
      data,
    },
  ].slice(-MAX_ENTRIES);
  return persistAuditTrail(next);
}

export function nameAuditEntry(entries: AuditEntry[], id: string, name: string): AuditEntry[] {
  const normalizedName = name.trim();
  const next = entries.map((entry) =>
    entry.id === id
      ? { ...entry, ...(normalizedName ? { name: normalizedName } : { name: undefined }) }
      : entry,
  );
  return persistAuditTrail(next);
}

export function buildAuditTrailFile(entries: AuditEntry[]): AuditTrailFile {
  return {
    app: "aquafulness-audit-trail",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}
