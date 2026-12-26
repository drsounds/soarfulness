import type { StoredSample } from "./sampleStore";

// The user's own sounds, in IndexedDB on this device. Nothing is sent anywhere.

const DB_NAME = "aquafulness-synth-samples";
const STORE = "samples";

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => {
      // Another tab opening a newer version must not be blocked by this one.
      req.result.onversionchange = () => {
        req.result.close();
        opening = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    // Wait for the transaction, not just the request: only then is a write really saved.
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error("Storage write was aborted"));
  });
}

export const sampleDb = {
  get: (id: string) => run("readonly", (s) => s.get(id) as IDBRequest<StoredSample | undefined>),
  all: () => run("readonly", (s) => s.getAll() as IDBRequest<StoredSample[]>),
  put: (sample: StoredSample) => run("readwrite", (s) => s.put(sample)).then(() => undefined),
  delete: (id: string) => run("readwrite", (s) => s.delete(id)).then(() => undefined),
};
