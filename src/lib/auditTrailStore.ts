import {
  MAX_AUDIT_ENTRIES,
  sortAuditEntries,
  type AuditEntry,
  type AuditReason,
} from "./auditTrail";
import {
  createIdbAuditBackend,
  createMemoryAuditBackend,
  type AuditTrailBackend,
} from "./auditTrailIdb";

// The live audit trail. Kept outside React state on purpose: the automatic
// snapshot runs every few seconds, and putting the list in the Index route's
// state re-rendered the whole route (and SettingsPanel) on every snapshot.
// Only the components that show the list subscribe to it, through
// useSyncExternalStore(store.subscribe, store.getEntries).
//
// Cost per snapshot is one JSON.stringify of the new state (to tell whether
// anything changed) plus one IndexedDB record. The previous version
// stringified the last entry again for the comparison and re-wrote all 300
// entries to localStorage synchronously, which took 10+ ms on the main
// thread every 10 s once the trail was full: the recurring frame drop.
export class AuditTrailStore {
  private entries: AuditEntry[] = [];
  // JSON of the last entry's data, so a tick with nothing changed costs a
  // single stringify. null = not known yet (computed on demand).
  private lastKey: string | null = null;
  private hydrated = false;
  private readonly listeners = new Set<() => void>();
  private readonly backend: AuditTrailBackend;
  readonly ready: Promise<void>;

  constructor(backend: AuditTrailBackend) {
    this.backend = backend;
    this.ready = this.hydrate();
  }

  getEntries = (): AuditEntry[] => this.entries;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  // Adds a snapshot. Without `force`, a snapshot equal to the last entry is
  // skipped. Returns the new entry, or null when nothing was added.
  record(
    data: Record<string, unknown>,
    reason: AuditReason,
    {
      force = false,
      savedAt = new Date().toISOString(),
    }: { force?: boolean; savedAt?: string } = {},
  ): AuditEntry | null {
    let key: string;
    try {
      key = JSON.stringify(data);
    } catch {
      return null;
    }
    if (!force && this.entries.length > 0 && this.lastEntryKey() === key) return null;
    const entry: AuditEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      savedAt,
      reason,
      data,
    };
    const next = [...this.entries, entry];
    const removed = next.slice(0, Math.max(0, next.length - MAX_AUDIT_ENTRIES));
    this.entries = next.slice(removed.length);
    this.lastKey = key;
    if (this.hydrated)
      this.backend.write(
        [entry],
        removed.map((e) => e.id),
      );
    this.emit();
    return entry;
  }

  rename(id: string, name: string): void {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const changed: AuditEntry = { ...this.entries[index], name: name.trim() || undefined };
    this.entries = this.entries.map((entry, i) => (i === index ? changed : entry));
    if (this.hydrated) this.backend.write([changed], []);
    this.emit();
  }

  find(id: string): AuditEntry | undefined {
    return this.entries.find((entry) => entry.id === id);
  }

  private lastEntryKey(): string | null {
    if (this.lastKey === null && this.entries.length > 0) {
      try {
        this.lastKey = JSON.stringify(this.entries[this.entries.length - 1].data);
      } catch {
        return null;
      }
    }
    return this.lastKey;
  }

  // Loads stored history and merges in anything recorded before it arrived
  // (the session-start snapshot is taken on mount, before the load ends).
  private async hydrate(): Promise<void> {
    const stored = await this.backend.load();
    const early = this.entries;
    const byId = new Map(stored.map((entry) => [entry.id, entry]));
    for (const entry of early) byId.set(entry.id, entry);
    const merged = sortAuditEntries([...byId.values()]);
    const removed = merged.slice(0, Math.max(0, merged.length - MAX_AUDIT_ENTRIES));
    const kept = merged.slice(removed.length);
    const keptIds = new Set(kept.map((entry) => entry.id));
    const last = early[early.length - 1];
    if (!last || kept[kept.length - 1]?.id !== last.id) this.lastKey = null;
    this.entries = kept;
    this.hydrated = true;
    this.backend.write(
      early.filter((entry) => keptIds.has(entry.id)),
      removed.filter((entry) => !early.includes(entry)).map((entry) => entry.id),
    );
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}

export function createAuditTrailStore(): AuditTrailStore {
  return new AuditTrailStore(createIdbAuditBackend() ?? createMemoryAuditBackend());
}
