// Minimal promise wrapper around IndexedDB (no dependency).

const DB_NAME = 'cantional';
const VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entities')) {
        const s = db.createObjectStore('entities', { keyPath: ['room', 'kind', 'id'] });
        s.createIndex('room', 'room');
      }
      if (!db.objectStoreNames.contains('rooms')) db.createObjectStore('rooms', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<T>(store: string, index?: string, query?: IDBValidKey | IDBKeyRange): Promise<T[]> {
  const db = await openDb();
  const s = db.transaction(store, 'readonly').objectStore(store);
  return done((index ? s.index(index) : s).getAll(query) as IDBRequest<T[]>);
}

export async function get<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  return done(db.transaction(store, 'readonly').objectStore(store).get(key) as IDBRequest<T | undefined>);
}

/** Write several values in one transaction. */
export async function putMany(store: string, values: unknown[]): Promise<void> {
  if (!values.length) return;
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  const s = tx.objectStore(store);
  for (const v of values) s.put(v);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Save entities, deletions and room sequence numbers in one transaction, so a room's
 * sequence number is never stored without the changes it stands for.
 */
export async function commit(entities: unknown[], removed: IDBValidKey[], rooms: unknown[]): Promise<void> {
  if (!entities.length && !removed.length && !rooms.length) return;
  const db = await openDb();
  const tx = db.transaction(['entities', 'rooms'], 'readwrite');
  const es = tx.objectStore('entities');
  for (const v of entities) es.put(v);
  for (const k of removed) es.delete(k);
  const rs = tx.objectStore('rooms');
  for (const r of rooms) rs.put(r);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function del(store: string, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  await done(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}

export async function deleteRoom(room: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['entities', 'rooms'], 'readwrite');
  tx.objectStore('entities').delete(IDBKeyRange.bound([room], [room, []]));
  tx.objectStore('rooms').delete(room);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
