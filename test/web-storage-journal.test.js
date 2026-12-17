import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { journaledWebStorageBackend } from '../src/vault/web-storage-journal.js';

globalThis.IDBKeyRange = IDBKeyRange;

function storage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
}

test('journal coordinates stale storage views, writes and deletions', async () => {
  const factory = new IDBFactory();
  const firstStorage = storage(), secondStorage = storage();
  const first = await journaledWebStorageBackend(firstStorage, factory);
  const second = await journaledWebStorageBackend(secondStorage, factory);
  const prefix = 'secured-storage:v3:test:r:', key = prefix + 'a', other = prefix + 'b';
  try {
    await first.write([[key, 'ciphertext-1'], [other, 'ciphertext-b']], []);
    assert.equal(secondStorage.getItem(key), null);
    assert.equal(await second.read(key), 'ciphertext-1');
    await second.remember(key, 'ciphertext-2');
    assert.equal(await first.read(key), 'ciphertext-2');
    assert.deepEqual(await first.page(prefix, null, 10), [key, other]);
    await first.write([], [key]);
    assert.equal(await second.read(key), null);
    assert.deepEqual(await second.page(prefix, null, 10), [other]);
    await second.write([[key, 'ciphertext-3']], []);
    assert.equal(await first.read(key), 'ciphertext-3');
    assert.deepEqual(await first.page(prefix, key, 10), [other]);
  } finally { first.close(); second.close(); }
});

test('journal restores the previous value when Web Storage rejects a write', async () => {
  const factory = new IDBFactory(), web = storage();
  const backend = await journaledWebStorageBackend(web, factory);
  const key = 'secured-storage:v3:test:r:a';
  try {
    await backend.write([[key, 'old']], []);
    web.setItem = () => { throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); };
    await assert.rejects(backend.remember(key, 'new'), error => error.code === 'QUOTA_EXCEEDED');
    assert.equal(await backend.read(key), 'old');
  } finally { backend.close(); }
});
