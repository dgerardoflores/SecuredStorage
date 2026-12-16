import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureVault } from 'secured-storage/vault';
import { b64, random, derive, seal, importDataKey, utf8, unseal } from '../src/vault/crypto.js';

function memory() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key(i) { return [...data.keys()][i] ?? null; },
    getItem(k) { return data.get(k) ?? null; },
    setItem(k, v) { data.set(k, String(v)); },
    removeItem(k) { data.delete(k); }
  };
}
const locks = { request: async (_name, operation) => operation() };
const options = storage => ({ namespace: 'app', storage, crypto: webcrypto, locks });
const oldPass = 'frase anterior de prueba', newPass = 'frase nueva de prueba';
const code = expected => error => error.code === expected;
const snapshot = storage => Array.from({ length: storage.length }, (_, i) => {
  const key = storage.key(i);
  return [key, storage.getItem(key)];
});

test('la rotación crea otra clave y el checkpoint externo detecta retrocesos', async () => {
  const storage = memory();
  const vault = await createSecureVault(options(storage));
  await vault.initialize(oldPass);
  await vault.set('anterior', 1);
  const old = snapshot(storage), oldCheckpoint = await vault.createCheckpoint();
  const oldMeta = JSON.parse(storage.getItem('secured-storage:v3:app:meta'));
  const oldKek = await derive(webcrypto, oldPass, Uint8Array.from(atob(oldMeta.salt), c => c.charCodeAt(0)));
  const oldRaw = await unseal(webcrypto, oldKek, oldMeta, JSON.stringify([3, 'app', 'key-v4',
    JSON.stringify([oldMeta.rev, oldMeta.generation])]));
  const oldKey = await importDataKey(webcrypto, oldRaw);
  oldRaw.fill(0);
  await vault.rotatePassphrase(newPass);
  await vault.set('posterior', 2);
  const current = snapshot(storage), checkpoint = await vault.createCheckpoint();
  const newRecord = current.find(([k]) => k.includes(':g:') && k.includes(':r:'));
  const id = newRecord[0].split(':').pop();
  await assert.rejects(unseal(webcrypto, oldKey, JSON.parse(newRecord[1]), JSON.stringify([3, 'app', 'record-id', id])),
    code('DECRYPTION_FAILED'));
  assert.notEqual(checkpoint, oldCheckpoint);
  assert.equal(await vault.verifyCheckpoint(checkpoint), true);
  vault.lock();
  for (const [key] of snapshot(storage)) storage.removeItem(key);
  for (const [key, value] of old) storage.setItem(key, value);
  await assert.rejects(vault.unlock(oldPass, { checkpoint }), code('CHECKPOINT_MISMATCH'));
  assert.equal(vault.isLocked(), true);
  for (const [key] of snapshot(storage)) storage.removeItem(key);
  for (const [key, value] of current) storage.setItem(key, value);
  await assert.rejects(vault.unlock(oldPass), code('UNLOCK_FAILED'));
  await vault.unlock(newPass, { checkpoint });
  assert.equal(await vault.get('posterior'), 2);
  // Replaying a record within the active generation is also detected.
  const name = current.find(([k]) => k.includes(':g:') && k.includes(':r:'))[0];
  storage.removeItem(name);
  assert.equal(await vault.verifyCheckpoint(checkpoint), false);
  vault.dispose();
});

test('fallo durante el recifrado conserva la generación anterior', async () => {
  const storage = memory(), vault = await createSecureVault(options(storage));
  await vault.initialize(oldPass);
  await vault.setMany([['a', 1], ['b', 2]]);
  const before = snapshot(storage);
  const write = storage.setItem;
  let staged = 0;
  storage.setItem = (key, value) => {
    if (key.includes(':g:') && ++staged === 2) throw Object.assign(new Error(), { name: 'QuotaExceededError' });
    write(key, value);
  };
  await assert.rejects(vault.rotatePassphrase(newPass), code('QUOTA_EXCEEDED'));
  storage.setItem = write;
  assert.deepEqual(snapshot(storage), before);
  vault.lock();
  await vault.unlock(oldPass);
  assert.deepEqual(await vault.getMany(['a', 'b']), [1, 2]);
  vault.dispose();
});

test('una bóveda v3 se abre y actualiza a v4 con rotación', async () => {
  const storage = memory(), crypto = webcrypto, ns = 'app';
  const aad = (purpose, id) => JSON.stringify([3, ns, purpose, id]);
  const raw = random(crypto, 32), salt = random(crypto, 16), rev = b64(random(crypto, 16));
  const kek = await derive(crypto, oldPass, salt);
  const meta = { v: 3, kdf: 'PBKDF2-SHA256', iterations: 600000, rev, salt: b64(salt),
    ...await seal(crypto, kek, raw, aad('key', rev)) };
  const key = await importDataKey(crypto, raw);
  const bytes = utf8(JSON.stringify({ value: 'dato', expiresAt: null }));
  const record = { v: 3, ...await seal(crypto, key, bytes, aad('record', 'privado')) };
  raw.fill(0); bytes.fill(0);
  storage.setItem('secured-storage:v3:app:meta', JSON.stringify(meta));
  storage.setItem('secured-storage:v3:app:r:privado', JSON.stringify(record));
  const vault = await createSecureVault(options(storage));
  await vault.unlock(oldPass);
  assert.deepEqual(await vault.keys(), ['privado']);
  await vault.rotatePassphrase(newPass);
  assert.equal(JSON.parse(storage.getItem('secured-storage:v3:app:meta')).v, 4);
  assert.equal(storage.getItem('secured-storage:v3:app:r:privado'), null);
  assert.equal(await vault.get('privado'), 'dato');
  vault.dispose();
});

test('metadatos corruptos bloquean y lecturas masivas tienen presupuesto', async () => {
  const storage = memory(), vault = await createSecureVault(options(storage));
  await vault.initialize(oldPass);
  await vault.set('large', 'x'.repeat(3 * 1024 * 1024));
  await assert.rejects(vault.getMany(['large', 'large']), code('INVALID_VALUE'));
  const meta = 'secured-storage:v3:app:meta';
  storage.setItem(meta, '{bad');
  await assert.rejects(vault.get('large'), code('INVALID_RECORD'));
  assert.equal(vault.isLocked(), true);
  vault.dispose();
});
