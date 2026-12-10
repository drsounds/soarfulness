import {
  LEGACY_AUDIT_STORAGE_KEY,
  isAuditEntry,
  sortAuditEntries,
  type AuditEntry,
} from "./auditTrail";

// Where AuditTrailStore keeps its entries. Writes are per entry, so a new
// snapshot costs one small record instead of re-writing the whole trail.
export type AuditTrailBackend = {
  // Every stored entry, oldest first. Never rejects: no storage → [].
  load(): Promise<AuditEntry[]>;
  // Stores `put` (new or changed entries) and removes `remove` (ids).
  // Fire and forget: failures are logged, never thrown.
  write(put: AuditEntry[], remove: string[]): void;
};

const DB_NAME = "aquafulness-audit-trail";
const STORE = "entries";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readLegacyTrail(): AuditEntry[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isAuditEntry) : [];
  } catch {
    return [];
  }
}

// IndexedDB backend: one record per entry (keyPath "id"). The disk write
// happens off the main thread; only the structured clone of the one entry
// being written runs on it. On first load, history saved by the old
// localStorage version is moved over and the big localStorage key removed.
export function createIdbAuditBackend(): AuditTrailBackend | null {
  if (typeof indexedDB === "undefined") return null;
  let dbPromise: Promise<IDBDatabase> | null = null;
  const openDb = () => {
    if (!dbPromise) {
      dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) {
            req.result.createObjectStore(STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error("blocked"));
      });
      dbPromise.catch(() => {
        dbPromise = null;
      });
    }
    return dbPromise;
  };

  return {
    async load() {
      try {
        const db = await openDb();
        const legacy = readLegacyTrail();
        if (legacy.length > 0) {
          const tx = db.transaction(STORE, "readwrite");
          for (const entry of legacy) tx.objectStore(STORE).put(entry);
          await new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          });
        }
        try {
          window.localStorage.removeItem(LEGACY_AUDIT_STORAGE_KEY);
        } catch {
          /* storage disabled — nothing to clean up */
        }
        const all = await request(
          db.transaction(STORE, "readonly").objectStore(STORE).getAll() as IDBRequest<unknown[]>,
        );
        return sortAuditEntries(all.filter(isAuditEntry));
      } catch (err) {
        console.warn("Couldn't load the audit trail", err);
        return readLegacyTrail();
      }
    },
    write(put, remove) {
      if (put.length === 0 && remove.length === 0) return;
      openDb()
        .then((db) => {
          const tx = db.transaction(STORE, "readwrite");
          const store = tx.objectStore(STORE);
          for (const id of remove) store.delete(id);
          for (const entry of put) store.put(entry);
          tx.onerror = () => console.warn("Couldn't save the audit trail", tx.error);
        })
        .catch((err) => console.warn("Couldn't save the audit trail", err));
    },
  };
}

// In-memory only: used where IndexedDB is missing (SSR, very old WebViews)
// and in tests. History then lasts for the session.
export function createMemoryAuditBackend(initial: AuditEntry[] = []): AuditTrailBackend & {
  records: Map<string, AuditEntry>;
} {
  const records = new Map(initial.map((entry) => [entry.id, entry]));
  return {
    records,
    async load() {
      return sortAuditEntries([...records.values()]);
    },
    write(put, remove) {
      for (const id of remove) records.delete(id);
      for (const entry of put) records.set(entry.id, entry);
    },
  };
}
