import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureVault, VaultError } from 'secured-storage/vault';

function memory() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.get(k) ?? null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}
function lockManager() {
  const pending = new Map();
  return { request(name, fn) {
    const next = (pending.get(name) ?? Promise.resolve()).then(fn);
    pending.set(name, next.then(() => {}, () => {}));
    return next;
  } };
}
const oldPass = 'una frase anterior larga';
const newPass = 'una frase nueva y larga';
const code = expected => error => error instanceof VaultError && error.code === expected;
function options(storage, locks = lockManager()) {
  return { namespace: 'app', storage, locks, crypto: webcrypto };
}

test('bloquea, rota y conserva datos sin almacenar contraseñas', async () => {
  const storage = memory(), locks = lockManager();
  const vault = await createSecureVault(options(storage, locks));
  assert.equal(vault.isLocked(), true);
  await assert.rejects(vault.get('x'), code('LOCKED'));
  await vault.initialize(oldPass);
  await vault.set('x', { nombre: 'María' });
  assert.ok(!Array.from({ length: storage.length }, (_, i) => storage.getItem(storage.key(i))).join().includes(oldPass));
  const second = await createSecureVault(options(storage, locks));
  await second.unlock(oldPass);
  await vault.rotatePassphrase(newPass);
  assert.equal(second.isLocked(), true);
  vault.lock();
  await assert.rejects(vault.unlock(oldPass), code('UNLOCK_FAILED'));
  await vault.unlock(newPass);
  assert.deepEqual(await vault.get('x'), { nombre: 'María' });
  await assert.rejects(vault.initialize(newPass), code('ALREADY_INITIALIZED'));
  vault.dispose(); second.dispose();
});

test('has, lotes, TTL, eventos y migración sin sobrescribir', async () => {
  const vault = await createSecureVault(options(memory()));
  await vault.initialize(oldPass);
  const events = [];
  const unsubscribe = vault.subscribe(event => events.push(event.type));
  await vault.setMany([['null', null], ['a', 1]]);
  assert.equal(await vault.has('null'), true);
  assert.equal(await vault.has('missing'), false);
  assert.deepEqual(await vault.getMany(['a', 'null', 'missing']), [1, null, null]);
  await vault.set('temp', 2, { ttlMs: 1 });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(await vault.has('temp'), false);
  assert.equal(await vault.pruneExpired(), 1);
  assert.deepEqual(await vault.keys(), ['a', 'null']);
  const result = await vault.migrateFrom({ get: key => ({ a: 9, b: 3 })[key] ?? null }, ['a', 'b', 'missing']);
  assert.deepEqual(result, { migrated: ['b'], skipped: ['a', 'missing'], failed: [] });
  assert.equal(await vault.get('a'), 1);
  assert.ok(events.includes('set') && events.includes('delete'));
  unsubscribe();
  vault.dispose();
});

test('copia cifrada portable y rechazo de modificaciones', async () => {
  const first = await createSecureVault(options(memory()));
  await first.initialize(oldPass);
  await first.set('secret', { text: 'privado' });
  const backup = await first.exportEncrypted(newPass);
  assert.ok(!backup.includes('privado') && !backup.includes('secret'));
  const second = await createSecureVault(options(memory()));
  await second.initialize(oldPass);
  await assert.rejects(second.importEncrypted(backup, oldPass), code('DECRYPTION_FAILED'));
  assert.deepEqual(await second.importEncrypted(backup, newPass), { imported: ['secret'], skipped: [] });
  assert.deepEqual(await second.get('secret'), { text: 'privado' });
  assert.deepEqual(await second.importEncrypted(backup, newPass), { imported: [], skipped: ['secret'] });
  first.dispose(); second.dispose();
});

test('una rotación fallida conserva el acceso con la contraseña anterior', async () => {
  const storage = memory(), locks = lockManager();
  const vault = await createSecureVault(options(storage, locks));
  await vault.initialize(oldPass);
  await vault.set('a', 1);
  const original = storage.setItem;
  storage.setItem = () => { throw Object.assign(new Error(), { name: 'QuotaExceededError' }); };
  await assert.rejects(vault.rotatePassphrase(newPass), code('QUOTA_EXCEEDED'));
  storage.setItem = original;
  vault.lock();
  await vault.unlock(oldPass);
  assert.equal(await vault.get('a'), 1);
  vault.dispose();
});

test('rechaza metadatos alterados incluso con la misma revisión', async () => {
  const storage = memory();
  const vault = await createSecureVault(options(storage));
  await vault.initialize(oldPass);
  const name = storage.key(0);
  const meta = JSON.parse(storage.getItem(name));
  meta.ct = (meta.ct[0] === 'A' ? 'B' : 'A') + meta.ct.slice(1);
  storage.setItem(name, JSON.stringify(meta));
  await assert.rejects(vault.get('a'), code('VAULT_STALE'));
  assert.equal(vault.isLocked(), true);
  vault.dispose();
});

test('requiere coordinación explícita y bloquea la rotación sin Web Locks', async () => {
  const storage = memory();
  await assert.rejects(createSecureVault({ ...options(storage), locks: {} }), code('LOCK_UNAVAILABLE'));
  const vault = await createSecureVault({ ...options(storage), locks: {}, requireWebLocks: false });
  await vault.initialize(oldPass);
  await assert.rejects(vault.rotatePassphrase(newPass), code('LOCK_UNAVAILABLE'));
  vault.dispose();
  await assert.rejects(vault.get('x'), code('DISPOSED'));
});

test('deriva la contraseña al abrir, no en cada lectura o escritura', async () => {
  let derivations = 0;
  const subtle = {
    importKey: (...args) => webcrypto.subtle.importKey(...args),
    sign: (...args) => webcrypto.subtle.sign(...args),
    verify: (...args) => webcrypto.subtle.verify(...args),
    deriveKey: (...args) => { if (args[0].name === 'PBKDF2') derivations++; return webcrypto.subtle.deriveKey(...args); },
    encrypt: (...args) => webcrypto.subtle.encrypt(...args),
    decrypt: (...args) => webcrypto.subtle.decrypt(...args)
  };
  const crypto = { subtle, getRandomValues: bytes => webcrypto.getRandomValues(bytes) };
  const vault = await createSecureVault({ ...options(memory()), crypto });
  await vault.initialize(oldPass);
  assert.equal(derivations, 1);
  await vault.setMany([['a', 1], ['b', 2]]);
  await vault.getMany(['a', 'b']);
  assert.equal(derivations, 1);
  vault.lock();
  await vault.unlock(oldPass);
  assert.equal(derivations, 2);
  vault.dispose();
});

test('los listados autentican encabezados privados sin descifrar valores', async () => {
  const storage = memory();
  let valueDecryptions = 0;
  const subtle = {
    importKey: (...a) => webcrypto.subtle.importKey(...a),
    deriveKey: (...a) => webcrypto.subtle.deriveKey(...a),
    encrypt: (...a) => webcrypto.subtle.encrypt(...a),
    decrypt: (...a) => {
      if (new TextDecoder().decode(a[0].additionalData).includes('record-id')) valueDecryptions++;
      return webcrypto.subtle.decrypt(...a);
    },
    sign: (...a) => webcrypto.subtle.sign(...a),
    verify: (...a) => webcrypto.subtle.verify(...a)
  };
  const crypto = { subtle, getRandomValues: bytes => webcrypto.getRandomValues(bytes) };
  const vault = await createSecureVault({ ...options(storage), crypto });
  await vault.initialize(oldPass);
  await vault.setMany([['nombre-privado', 1], ['otro', 2]], { ttlMs: 60000 });
  assert.deepEqual(await vault.keys(), ['nombre-privado', 'otro']);
  assert.equal(valueDecryptions, 0);
  const names = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  assert.ok(!names.join().includes('nombre-privado'));
  assert.ok(!names.map(name => storage.getItem(name)).join().includes('nombre-privado'));
  const name = names.find(k => k.includes(':g:') && k.includes(':r:'));
  const record = JSON.parse(storage.getItem(name));
  record.header.ct = (record.header.ct[0] === 'A' ? 'B' : 'A') + record.header.ct.slice(1);
  storage.setItem(name, JSON.stringify(record));
  await assert.rejects(vault.keys(), code('DECRYPTION_FAILED'));
  vault.dispose();
});

test('migración cifrada conserva el origen y omite destinos existentes', async () => {
  const source = await createSecureVault(options(memory()));
  const target = await createSecureVault(options(memory()));
  await source.initialize(oldPass);
  await target.initialize(newPass);
  await source.setMany([['a', null], ['b', 2]]);
  await target.set('b', 9);
  assert.deepEqual(await source.migrateTo(target, 'frase de respaldo segura'),
    { verified: ['a'], unverified: [], skipped: ['b'] });
  assert.equal(await target.has('a'), true);
  assert.equal(await target.get('b'), 9);
  assert.equal(await source.get('b'), 2);
  source.dispose(); target.dispose();
});

test('detecta la desaparición de una bóveda abierta y bloquea la sesión', async () => {
  const storage = memory();
  const vault = await createSecureVault(options(storage));
  await vault.initialize(oldPass);
  await vault.set('a', 1);
  storage.removeItem(storage.key(0));
  await assert.rejects(vault.get('a'), code('VAULT_MISSING'));
  assert.equal(vault.isLocked(), true);
  vault.dispose();
});
