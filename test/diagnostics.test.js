import test from 'node:test';
import assert from 'node:assert/strict';
import { getStorageDiagnostics, requestPersistentStorage } from 'secured-storage/diagnostics';

test('diagnósticos estiman cuota sin solicitar persistencia y manejan denegación', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let requests = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { storage: {
    estimate: async () => ({ usage: 42, quota: 100 }),
    persisted: async () => false,
    persist: async () => { requests++; return false; }
  } } });
  try {
    const result = await getStorageDiagnostics();
    assert.deepEqual(result.estimate, { usage: 42, quota: 100 });
    assert.equal(result.persisted, false);
    assert.equal(requests, 0);
    assert.equal(await requestPersistentStorage(), 'denied');
    assert.equal(requests, 1);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  }
});
