import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createDomStorageAdapter } from '../dom-storage.js';
import { createStorageraAdapter } from '../storagera.js';
import { createSecureStorage } from '../modern.js';
import { createSecureVault } from '../vault.js';

function memory() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i]; },
    getItem(key) { return map.get(key) ?? null; },
    setItem(key, value) { map.set(key, value); },
    removeItem(key) { map.delete(key); }
  };
}
const options = storage => ({
  namespace: 'integration', driver: 'custom', storage,
  crypto: webcrypto, requireWebLocks: false
});

test('adapter normalizes legacy keys and rejects non-string data', () => {
  const raw = memory();
  const adapter = createDomStorageAdapter(raw);
  assert.equal(adapter.key(0), null);
  adapter.setItem('a', 'ciphertext');
  assert.equal(raw.getItem('a'), 'ciphertext');
  assert.equal(adapter.length, 1);
  raw.setItem('bad', 42);
  assert.throws(() => adapter.getItem('bad'), TypeError);
  assert.throws(() => adapter.setItem('a', {}), TypeError);
  assert.throws(() => createDomStorageAdapter({}), TypeError);
  raw.setItem = async () => {};
  assert.throws(() => adapter.setItem('a', 'ciphertext'), TypeError);
  adapter.removeItem('a');
});

test('custom vaults notify only listeners using the same adapter', async () => {
  const storage = createDomStorageAdapter(memory());
  const otherStorage = createDomStorageAdapter(memory());
  const first = await createSecureVault(options(storage));
  const same = await createSecureVault(options(storage));
  const other = await createSecureVault(options(otherStorage));
  const sameEvents = [], otherEvents = [];
  same.subscribe(event => sameEvents.push(event.type));
  other.subscribe(event => otherEvents.push(event.type));
  try {
    await first.initialize('una frase de prueba larga');
    await same.unlock('una frase de prueba larga');
    await first.set('theme', { value: 'dark' });
    assert.deepEqual(await same.get('theme'), { value: 'dark' });
    assert.ok(sameEvents.includes('set'));
    assert.deepEqual(otherEvents, []);
    assert.ok(!JSON.stringify(Array.from({ length: storage.length }, (_, i) =>
      storage.getItem(storage.key(i)))).includes('dark'));
  } finally { first.dispose(); same.dispose(); other.dispose(); }
});

test('custom driver requires explicit storage', async () => {
  await assert.rejects(createSecureVault(options(undefined)), error => error.code === 'STORAGE_UNAVAILABLE');
});

test('Storagera and legacy adapter exports are compatible', () => {
  const raw = memory();
  assert.equal(createStorageraAdapter, createDomStorageAdapter);
  for (const adapter of [createStorageraAdapter(raw), createDomStorageAdapter(raw)]) {
    adapter.setItem('theme', 'dark');
    assert.equal(adapter.getItem('theme'), 'dark');
  }
});

async function checkStoragera(createMemoryWebStorage, LegacyStorage) {
  for (const raw of [createMemoryWebStorage(), new LegacyStorage(null, { strict: true })]) {
    const storage = createStorageraAdapter(raw);
    const simple = await createSecureStorage({
      namespace: 'simple', passphrase: 'una frase de prueba larga',
      storage, crypto: webcrypto
    });
    await simple.set('theme', 'dark');
    assert.equal(await simple.get('theme'), 'dark');
    await simple.clear();
    const vault = await createSecureVault(options(storage));
    try {
      await vault.initialize('una frase de prueba larga');
      await vault.set('profile', { name: 'Ana' });
      vault.lock();
      await vault.unlock('una frase de prueba larga');
      assert.deepEqual(await vault.get('profile'), { name: 'Ana' });
    } finally { vault.dispose(); }
  }
}

test('interoperates with the published Storagera package', async () => {
  const { createMemoryWebStorage } = await import('@gerardofloresdev/storagera/web-storage');
  const { default: LegacyStorage } = await import('@gerardofloresdev/storagera');
  await checkStoragera(createMemoryWebStorage, LegacyStorage);
});

// Optionally exercise an unpublished local checkout as well.
test('interoperates with a local Storagera checkout', {
  skip: !process.env.DOM_STORAGE_PATH
}, async () => {
  const root = resolve(process.env.DOM_STORAGE_PATH);
  const load = path => import(pathToFileURL(resolve(root, path)).href);
  const { createMemoryWebStorage } = await load('web-storage.mjs');
  const { default: LegacyStorage } = await load('lib/index.js');
  await checkStoragera(createMemoryWebStorage, LegacyStorage);
});
