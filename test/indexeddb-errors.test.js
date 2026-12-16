import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDbBackend } from '../src/vault/backend.js';

test('traduce abortos de cuota de IndexedDB sin borrar datos', async () => {
  const quota = Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
  const db = {
    transaction() {
      const tx = {
        error: quota,
        objectStore() { return { put() {
          queueMicrotask(() => {
            tx.onerror?.({ target: { error: quota } });
            tx.onabort?.();
          });
        } }; }
      };
      return tx;
    },
    close() {}
  };
  const factory = { open() {
    const req = { result: db };
    queueMicrotask(() => req.onsuccess());
    return req;
  } };
  const backend = await indexedDbBackend(factory);
  await assert.rejects(backend.write([['key', 'value']], []), error => error.code === 'QUOTA_EXCEEDED');
  backend.close();
});
