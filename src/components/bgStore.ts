// Per-viewer custom map backgrounds kept in IndexedDB. Every call tolerates
// storage being unavailable (private windows, blocked site data).
const DB = 'exodex';
const STORE = 'backgrounds';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export const getBackground = (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key)).then((b) => b ?? null);
export const setBackground = (key: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key)).then((r) => r !== null);
export const clearBackground = (key: string) => run('readwrite', (s) => s.delete(key));
