import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import * as root from 'secured-storage';
import * as modern from 'secured-storage/modern';
import * as legacy from 'secured-storage/legacy';

test('las entradas npm comparten sus exportaciones', () => {
  assert.equal(root.createSecureStorage, modern.createSecureStorage);
  assert.equal(root.SecureStorageError, modern.SecureStorageError);
  assert.equal(root.SecuredStorage, legacy.SecuredStorage);
  assert.equal(root.TypesStorages, legacy.TypesStorages);
  assert.equal('SecuredStorage' in modern, false);
});

test('la distribución moderna cifra con Web Crypto', async () => {
  const entries = new Map();
  const storage = {
    get length() { return entries.size; },
    key(i) { return [...entries.keys()][i] ?? null; },
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, value); },
    removeItem(key) { entries.delete(key); }
  };
  const store = await modern.createSecureStorage({
    namespace: 'dist', passphrase: 'una frase de prueba larga', storage, crypto: webcrypto
  });
  await store.set('value', { ok: true });
  assert.deepEqual(await store.get('value'), { ok: true });
});
