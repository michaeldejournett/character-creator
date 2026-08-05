// Persistent response cache for the D&D 5e APIs, backed by IndexedDB.
// The public APIs are slow (multi-second list queries) but their content is
// effectively static, so cached responses make every visit after the first
// load instantly. Falls back to no caching when IndexedDB is unavailable.

const DB_NAME = 'dnd5e-api-cache';
const STORE = 'responses';
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function cacheGet(key, { allowStale = false } = {}) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => {
        const entry = req.result;
        if (entry && (allowStale || Date.now() - entry.t < TTL_MS)) resolve(entry.d);
        else resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheSet(key, data) {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ t: Date.now(), d: data }, key);
  } catch {
    // Quota or transaction failure — caching is best-effort
  }
}
