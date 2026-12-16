import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureStorage, SecureStorageError } from '../index.js';

class MemoryStorage {
  #items = new Map();
  get length() { return this.#items.size; }
  key(index) { return [...this.#items.keys()][index] ?? null; }
  getItem(key) { return this.#items.get(key) ?? null; }
  setItem(key, value) { this.#items.set(key, String(value)); }
  removeItem(key) { this.#items.delete(key); }
}

const passphrase = 'una frase larga de prueba';
const open = (storage, namespace = 'app', password = passphrase) =>
  createSecureStorage({ storage, namespace, passphrase: password, crypto: webcrypto });
const hasCode = code => err => err instanceof SecureStorageError && err.code === code;

test('cifra y recupera JSON en otra instancia sin guardar la contraseña', async () => {
  const disk = new MemoryStorage();
  const first = await open(disk);
  await first.set('usuario', { nombre: 'María', activo: true });
  const raw = disk.getItem(disk.key(0));
  assert.ok(!raw.includes('María') && !raw.includes(passphrase));
  const second = await open(disk);
  assert.deepEqual(await second.get('usuario'), { nombre: 'María', activo: true });
  assert.equal(await second.get('ausente'), null);
  await first.set('usuario', { nombre: 'María', activo: true });
  const next = disk.getItem(disk.key(0));
  assert.notEqual(JSON.parse(raw).salt, JSON.parse(next).salt);
  assert.notEqual(JSON.parse(raw).iv, JSON.parse(next).iv);
});

test('contraseña incorrecta no permite leer, sobrescribir ni borrar', async () => {
  const disk = new MemoryStorage();
  const good = await open(disk);
  await good.set('a', 'secreto');
  const bad = await open(disk, 'app', 'otra contraseña larga');
  await assert.rejects(bad.get('a'), hasCode('DECRYPTION_FAILED'));
  await assert.rejects(bad.set('a', 'nuevo'), hasCode('DECRYPTION_FAILED'));
  await assert.rejects(bad.set('otra', 'nuevo'), hasCode('DECRYPTION_FAILED'));
  await assert.rejects(bad.delete('a'), hasCode('DECRYPTION_FAILED'));
  await assert.rejects(bad.clear(), hasCode('DECRYPTION_FAILED'));
  assert.equal(await good.get('a'), 'secreto');
});

test('alterar o mover un registro invalida su autenticación', async () => {
  const disk = new MemoryStorage();
  const store = await open(disk);
  await store.set('a', 'uno');
  await store.set('b', 'dos');
  const a = disk.key(0);
  const b = disk.key(1);
  disk.setItem(b, disk.getItem(a));
  await assert.rejects(store.get('b'), hasCode('DECRYPTION_FAILED'));
  disk.setItem(a, '{broken');
  await assert.rejects(store.get('a'), hasCode('INVALID_RECORD'));
  await assert.rejects(store.clear(), hasCode('INVALID_RECORD'));
  assert.equal(disk.length, 2);
});

test('clear solo borra el espacio propio y delete informa si existía', async () => {
  const disk = new MemoryStorage();
  disk.setItem('unrelated', 'original');
  const first = await open(disk, 'app');
  const second = await open(disk, 'app:otra');
  await first.set('x', 1);
  await second.set('x', 2);
  assert.equal(await first.delete('missing'), false);
  await first.clear();
  assert.equal(await first.get('x'), null);
  assert.equal(await second.get('x'), 2);
  assert.equal(disk.getItem('unrelated'), 'original');
  assert.equal(await second.delete('x'), true);
});

test('rechaza opciones, valores no serializables y fallos de almacenamiento', async () => {
  const disk = new MemoryStorage();
  await assert.rejects(open(disk, ''), hasCode('INVALID_OPTIONS'));
  await assert.rejects(open(disk, 'app', 'corta'), hasCode('INVALID_OPTIONS'));
  await assert.rejects(createSecureStorage({ namespace: 'a', passphrase, crypto: {} }), hasCode('CRYPTO_UNAVAILABLE'));
  const store = await open(disk);
  const cycle = {}; cycle.self = cycle;
  await assert.rejects(store.set('x', cycle), hasCode('INVALID_VALUE'));
  await assert.rejects(store.set('x', undefined), hasCode('INVALID_VALUE'));
  disk.setItem = () => { throw Object.assign(new Error(), { name: 'QuotaExceededError' }); };
  await assert.rejects(store.set('x', 1), hasCode('QUOTA_EXCEEDED'));
});
