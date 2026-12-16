import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureStorage } from '../index.js';

function memoryStorage() {
  const items = new Map();
  return {
    get length() { return items.size; },
    key(i) { return [...items.keys()][i] ?? null; },
    getItem(key) { return items.get(key) ?? null; },
    setItem(key, value) { items.set(key, value); },
    removeItem(key) { items.delete(key); }
  };
}
const options = storage => ({
  namespace: 'integrity', passphrase: 'una frase de prueba larga', storage, crypto: webcrypto
});
const invalid = error => error.code === 'INVALID_VALUE';

test('rechaza valores que JSON transformaría o descartaría', async () => {
  const store = await createSecureStorage(options(memoryStorage()));
  const circular = {}; circular.self = circular;
  const sparse = []; sparse[2] = 1;
  for (const value of [NaN, Infinity, -0, { n: undefined }, [() => {}], 1n, Symbol(), new Date(), circular, sparse]) {
    await assert.rejects(store.set('x', value), invalid);
  }
  assert.equal(await store.get('x'), null);
  const shared = { x: 1 };
  await store.set('ok', [shared, shared, null]);
  assert.deepEqual(await store.get('ok'), [{ x: 1 }, { x: 1 }, null]);
});

test('serializa escrituras simultáneas dentro del mismo entorno', async () => {
  const disk = memoryStorage();
  const a = await createSecureStorage(options(disk));
  const b = await createSecureStorage(options(disk));
  await Promise.all([a.set('first', 1), b.set('second', 2)]);
  assert.equal(await a.get('first'), 1);
  assert.equal(await b.get('second'), 2);
  await Promise.all([a.set('same', 1), b.set('same', 2)]);
  assert.ok([1, 2].includes(await a.get('same')));
});

test('limita tamaño y profundidad antes de cifrar y rechaza registros excesivos', async () => {
  const disk = memoryStorage();
  const store = await createSecureStorage(options(disk));
  await assert.rejects(createSecureStorage({ ...options(disk), passphrase: 'contraseña larga\ud800' }),
    error => error.code === 'INVALID_OPTIONS');
  let deep = 1;
  for (let i = 0; i < 66; i++) deep = [deep];
  await assert.rejects(store.set('deep', deep), invalid);
  await assert.rejects(store.set('big', 'x'.repeat(5 * 1024 * 1024 + 1)), invalid);
  disk.setItem('secured-storage:v2:integrity:bad', 'x'.repeat(8 * 1024 * 1024 + 1));
  await assert.rejects(store.get('bad'), error => error.code === 'INVALID_RECORD');
});

test('autentica sal, IV y contenido y rechaza parámetros alterados', async () => {
  const disk = memoryStorage();
  const store = await createSecureStorage(options(disk));
  await store.set('a', { value: 'secreto' });
  const key = disk.key(0);
  const original = disk.getItem(key);
  for (const field of ['salt', 'iv', 'ct']) {
    const record = JSON.parse(original);
    record[field] = (record[field][0] === 'A' ? 'B' : 'A') + record[field].slice(1);
    disk.setItem(key, JSON.stringify(record));
    await assert.rejects(store.get('a'), error => error.code === 'DECRYPTION_FAILED' || error.code === 'INVALID_RECORD');
  }
  for (const [field, value] of [['v', 99], ['alg', 'other'], ['iterations', 1]]) {
    const record = JSON.parse(original);
    record[field] = value;
    disk.setItem(key, JSON.stringify(record));
    await assert.rejects(store.get('a'), error => error.code === 'INVALID_RECORD');
  }
});
