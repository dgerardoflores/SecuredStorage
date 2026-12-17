import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureVault } from '../vault.js';

function fixture() {
  const data = new Map(), pending = new Map();
  let names = [];
  const storage = {
    get length() { return data.size; },
    key(i) { return names[i] ?? null; },
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) {
      if (!data.has(key)) names.push(key);
      data.set(key, value);
    },
    removeItem(key) {
      if (data.delete(key)) names = names.filter(name => name !== key);
    }
  };
  const locks = { request(name, fn) {
    const next = (pending.get(name) ?? Promise.resolve()).then(fn);
    pending.set(name, next.then(() => {}, () => {}));
    return next;
  } };
  return { namespace: 'regression', storage, locks, crypto: webcrypto };
}
const pass = 'una frase de prueba larga';
const code = expected => error => error.code === expected;

test('notifica las escrituras completadas si Web Storage agota la cuota', async () => {
  const options = fixture(), vault = await createSecureVault(options);
  const other = await createSecureVault(options);
  try {
    await vault.initialize(pass);
    await other.unlock(pass);
    const events = [], remote = [];
    vault.subscribe(event => events.push(event));
    other.subscribe(event => remote.push(event));
    const original = options.storage.setItem;
    let writes = 0;
    options.storage.setItem = (...args) => {
      if (++writes === 2) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      original(...args);
    };
    await assert.rejects(vault.setMany([['a', 1], ['b', 2]]), code('QUOTA_EXCEEDED'));
    assert.equal(await vault.get('a'), 1);
    assert.equal(await vault.get('b'), null);
    assert.deepEqual(events, [{ type: 'set', key: 'a' }]);
    assert.deepEqual(remote, [{ type: 'set', key: 'a' }]);
  } finally { vault.dispose(); other.dispose(); }
});

test('importación y migración reemplazan registros expirados sin overwrite', async () => {
  const source = await createSecureVault(fixture());
  const target = await createSecureVault(fixture());
  try {
    await source.initialize(pass); await target.initialize(pass);
    await source.set('a', 7);
    await target.setMany([['a', 1], ['b', 2]], { ttlMs: 1 });
    await new Promise(resolve => setTimeout(resolve, 15));
    assert.equal(await target.has('a'), false);
    const backup = await source.exportEncrypted(pass);
    assert.deepEqual(await target.importEncrypted(backup, pass), { imported: ['a'], skipped: [] });
    assert.equal(await target.get('a'), 7);
    assert.deepEqual(await target.migrateFrom({ get: () => 8 }, ['a', 'b']),
      { migrated: ['b'], skipped: ['a'], failed: [] });
    assert.equal(await target.get('b'), 8);
  } finally { source.dispose(); target.dispose(); }
});

test('las operaciones administrativas no dependen del antiguo límite de 10000 claves', async () => {
  const options = fixture(), vault = await createSecureVault(options);
  try {
    await vault.initialize(pass);
    for (let start = 0; start < 10001; start += 500) {
      const count = Math.min(500, 10001 - start);
      await vault.setMany(Array.from({ length: count }, (_, i) => ['k' + (start + i), start + i]));
    }
    assert.equal((await vault.keys()).length, 10001);
    await vault.rotatePassphrase('otra frase de prueba larga');
    assert.equal(await vault.get('k10000'), 10000);
    await vault.clear();
    assert.deepEqual(await vault.keys(), []);
  } finally { vault.dispose(); }
});
