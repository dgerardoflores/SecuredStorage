import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { SecuredStorage } from 'secured-storage/legacy';
import { createSecureVault } from 'secured-storage/vault';
import { legacyFixture } from './fixtures/legacy.js';

test('copia datos del formato heredado sin borrar ni sobrescribir el origen', async () => {
  function storage() {
    const items = new Map();
    return {
      get length() { return items.size; },
      key(i) { return [...items.keys()][i] ?? null; },
      getItem(k) { return items.get(k) ?? null; },
      setItem(k, v) { items.set(k, String(v)); },
      removeItem(k) { items.delete(k); }
    };
  }
  const keys = ['window', 'localStorage', 'crypto'];
  const descriptors = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    navigator: { userAgent: 'test' }, location: { origin: 'https://example.test' }
  } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage() });
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
  try {
    for (const [key, value] of legacyFixture('profile', { name: 'Ana' })) globalThis.localStorage.setItem(key, value);
    SecuredStorage.initalize();
    const vault = await createSecureVault({ namespace: 'migration', storage: storage(), crypto: webcrypto, requireWebLocks: false });
    await vault.initialize('una frase de prueba larga');
    const result = await vault.migrateFrom(SecuredStorage, ['profile', 'missing']);
    assert.deepEqual(result, { migrated: ['profile'], skipped: ['missing'], failed: [] });
    assert.deepEqual(await vault.get('profile'), { name: 'Ana' });
    assert.deepEqual(SecuredStorage.get('profile'), { name: 'Ana' });
    vault.dispose();
  } finally {
    keys.forEach((key, i) => {
      if (descriptors[i]) Object.defineProperty(globalThis, key, descriptors[i]);
      else delete globalThis[key];
    });
  }
});
