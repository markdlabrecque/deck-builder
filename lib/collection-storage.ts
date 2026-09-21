import type { CollectionSnapshot } from './collection-import';
import { parseCollectionUpload } from './collection-import';

const DB_NAME = 'vault.collections.v1';
const STORE = 'collection';
const KEY = 'active';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(new Error('Collection storage is unavailable. Allow website storage, then reload.'));
    request.onblocked = () => reject(new Error('Close other Vault tabs, then reload to open collection storage.'));
    request.onsuccess = () => resolve(request.result);
  });
}

export async function readCollectionSnapshot(): Promise<CollectionSnapshot | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readonly');
      const request = transaction.objectStore(STORE).get(KEY);
      request.onsuccess = () => {
        try {
          const value = request.result;
          if (value === undefined) { resolve(null); return; }
          if (value?.version !== 1 || typeof value.revision !== 'string' || !Array.isArray(value.catalog)
            || !Number.isFinite(Date.parse(value.importedAt)) || typeof value.fileName !== 'string'
            || value.catalog.some((card: { arenaId?: number; name?: string; typeLine?: string }) => !Number.isSafeInteger(card?.arenaId) || typeof card?.name !== 'string' || typeof card?.typeLine !== 'string'))
            throw new Error('Invalid snapshot');
          parseCollectionUpload(JSON.stringify({ cards: value.entries }));
          resolve(value);
        } catch { reject(new Error('Saved collection could not be read. It has not been overwritten.')); }
      };
      request.onerror = () => reject(new Error('Saved collection could not be read. It has not been overwritten.'));
      transaction.onabort = () => reject(new Error('Collection storage could not be opened.'));
    });
  } finally { db.close(); }
}

// One atomic transaction; never accesses the separate deck localStorage key.
export async function saveCollectionSnapshot(snapshot: CollectionSnapshot, expectedRevision: string | null): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      let conflict = false;
      const request = store.get(KEY);
      request.onsuccess = () => {
        if ((request.result?.revision ?? null) !== expectedRevision) {
          conflict = true; transaction.abort(); return;
        }
        try { store.put(snapshot, KEY); } catch { transaction.abort(); }
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(new Error(conflict
        ? 'The collection changed in another tab. Reload before uploading again.'
        : 'The new collection could not be saved. Check available browser storage and try again. Your previous collection is unchanged.'));
      transaction.onerror = () => { /* onabort reports a failed transaction. */ };
    });
  } finally { db.close(); }
}
