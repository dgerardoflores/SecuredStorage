import { VaultError } from './errors.js';

const MAX_KEYS = 10000;
function tooManyKeys() { return new VaultError('INVALID_VALUE', 'Demasiadas claves en la bóveda.'); }

function failure(cause) {
  if (cause instanceof VaultError) return cause;
  return new VaultError(cause?.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE',
    'No se pudo acceder al almacenamiento.', { cause });
}
export function webStorageBackend(storage) {
  try {
    if (!storage || !['getItem', 'setItem', 'removeItem', 'key'].every(k => typeof storage[k] === 'function') ||
        typeof storage.length !== 'number') throw new Error();
  } catch (cause) { throw failure(cause); }
  return {
    async read(key) {
      try { return storage.getItem(key); } catch (cause) { throw failure(cause); }
    },
    async keys(prefix) {
      try {
        const keys = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key?.startsWith(prefix)) {
            if (keys.length >= MAX_KEYS) throw tooManyKeys();
            keys.push(key);
          }
        }
        return keys;
      } catch (cause) { throw failure(cause); }
    },
    async page(prefix, after, count) {
      try {
        // Web Storage has no ordered cursor. Keep only the smallest requested keys.
        const keys = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(prefix) || (after !== null && key <= after)) continue;
          let low = 0, high = keys.length;
          while (low < high) {
            const mid = (low + high) >>> 1;
            if (keys[mid] < key) low = mid + 1; else high = mid;
          }
          keys.splice(low, 0, key);
          if (keys.length > count) keys.pop();
        }
        return keys;
      } catch (cause) { throw failure(cause); }
    },
    async write(puts, deletes) {
      try {
        for (const [key, value] of puts) storage.setItem(key, value);
        for (const key of deletes) storage.removeItem(key);
      } catch (cause) { throw failure(cause); }
    },
    close() {}
  };
}

export async function indexedDbBackend(factory) {
  try { factory ??= globalThis.indexedDB; }
  catch (cause) { throw failure(cause); }
  if (!factory) throw failure(new Error('IndexedDB no disponible'));
  const db = await new Promise((resolve, reject) => {
    let request;
    try { request = factory.open('secured-storage-vault-v3', 1); }
    catch (cause) { reject(failure(cause)); return; }
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(failure(request.error));
    request.onblocked = () => {
      blocked = true;
      reject(failure(new Error('IndexedDB bloqueado')));
    };
  });
  db.onversionchange = () => db.close();
  function transaction(mode, action) {
    return new Promise((resolve, reject) => {
      let tx, result, operationError;
      try {
        tx = db.transaction('records', mode);
        const store = tx.objectStore('records');
        action(store, value => { result = value; }, error => {
          operationError = error;
          tx.abort();
        });
      } catch (cause) {
        try { tx?.abort(); } catch { /* Transaction may already be inactive. */ }
        reject(failure(cause)); return;
      }
      let requestError;
      tx.onerror = event => { requestError = event.target?.error; };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure(operationError ?? requestError ?? tx.error));
    });
  }
  return {
    read(key) {
      return transaction('readonly', (store, done) => {
        const req = store.get(key);
        req.onsuccess = () => done(req.result ?? null);
      });
    },
    keys(prefix) {
      return transaction('readonly', (store, done, abort) => {
        const keys = [];
        const req = store.openKeyCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) { done(keys); return; }
          if (keys.length >= MAX_KEYS) { abort(tooManyKeys()); return; }
          keys.push(cursor.key);
          cursor.continue();
        };
      });
    },
    page(prefix, after, count) {
      return transaction('readonly', (store, done) => {
        const keys = [];
        const req = store.openKeyCursor(IDBKeyRange.bound(after ?? prefix, prefix + '\uffff', after !== null));
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) { done(keys); return; }
          keys.push(cursor.key);
          if (keys.length === count) { done(keys); return; }
          cursor.continue();
        };
      });
    },
    write(puts, deletes) {
      return transaction('readwrite', store => {
        for (const [key, value] of puts) store.put(value, key);
        for (const key of deletes) store.delete(key);
      });
    },
    close() { db.close(); }
  };
}
