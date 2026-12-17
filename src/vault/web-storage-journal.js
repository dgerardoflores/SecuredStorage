import { indexedDbBackend, webStorageBackend } from './backend.js';

// Web Storage visibility can lag across browser processes even under Web Locks.
// Keep the latest encrypted value for atomically updated records in IndexedDB.
export async function journaledWebStorageBackend(storage, factory) {
  const web = webStorageBackend(storage);
  const journal = await indexedDbBackend(factory);
  const prefix = 'web-storage-journal:';
  const encode = value => JSON.stringify({ value });
  const decode = value => JSON.parse(value).value;

  async function change(key, value, remember, onPut) {
    const journalKey = prefix + key;
    const previous = await journal.read(journalKey);
    const tracked = remember || previous !== null || key.includes(':r:');
    if (tracked) await journal.write([[journalKey, encode(value)]], []);
    try {
      await web.write(value === null ? [] : [[key, value]], value === null ? [key] : [], onPut);
    } catch (cause) {
      if (tracked) {
        if (previous === null) await journal.write([], [journalKey]);
        else await journal.write([[journalKey, previous]], []);
      }
      throw cause;
    }
  }

  return {
    async read(key) {
      const entry = await journal.read(prefix + key);
      return entry === null ? web.read(key) : decode(entry);
    },
    async page(start, after, count) {
      const keys = [];
      let cursor = after;
      while (keys.length < count) {
        const [visible, tracked] = await Promise.all([
          web.page(start, cursor, count),
          journal.page(prefix + start, cursor === null ? null : prefix + cursor, count)
        ]);
        const candidates = [...new Set([...visible, ...tracked.map(key => key.slice(prefix.length))])].sort();
        if (!candidates.length) break;
        for (const key of candidates) {
          const entry = await journal.read(prefix + key);
          if (entry === null || decode(entry) !== null) keys.push(key);
          cursor = key;
          if (keys.length === count) break;
        }
        if (candidates.length < count) break;
      }
      return keys;
    },
    async write(puts, deletes, onPut) {
      for (const [key, value] of puts) await change(key, value, false, onPut);
      for (const key of deletes) await change(key, null, false);
    },
    remember(key, value) { return change(key, value, true); },
    close() { web.close(); journal.close(); }
  };
}
