import test from 'node:test';
import assert from 'node:assert/strict';
import { webStorageBackend, indexedDbBackend } from '../src/vault/backend.js';
import { withLocalLock } from '../src/core/locks.js';

const code = expected => error => error.code === expected;

test('Web Storage pagina por orden de clave y respeta prefijos y cursores', async () => {
  const data = new Map([['p:c', '3'], ['other', 'x'], ['p:a', '1'], ['p:b', '2']]);
  const storage = {
    get length() { return data.size; },
    key(i) { return [...data.keys()][i] ?? null; },
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, value); },
    removeItem(key) { data.delete(key); }
  };
  const backend = webStorageBackend(storage);
  assert.deepEqual(await backend.page('p:', null, 2), ['p:a', 'p:b']);
  assert.deepEqual(await backend.page('p:', 'p:b', 2), ['p:c']);
  assert.deepEqual(await backend.page('missing', null, 2), []);
  let completed = 0;
  await backend.write([['p:d', '4']], ['p:a'], () => completed++);
  assert.equal(completed, 1);
  assert.equal(await backend.read('p:a'), null);
  assert.equal(await backend.read('p:d'), '4');
  backend.close();
});

test('los errores de acceso se traducen a códigos estables', async () => {
  assert.throws(() => webStorageBackend(null), code('STORAGE_UNAVAILABLE'));
  const broken = {
    length: 1,
    key() { throw new Error('blocked'); },
    getItem() { throw new Error('blocked'); },
    setItem() { throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); },
    removeItem() { throw new Error('blocked'); }
  };
  const backend = webStorageBackend(broken);
  await assert.rejects(backend.read('x'), code('STORAGE_UNAVAILABLE'));
  await assert.rejects(backend.page('x', null, 1), code('STORAGE_UNAVAILABLE'));
  await assert.rejects(backend.write([['x', '1']], []), code('QUOTA_EXCEEDED'));
  await assert.rejects(backend.write([], ['x']), code('STORAGE_UNAVAILABLE'));
  await assert.rejects(indexedDbBackend({ open() { throw new Error('blocked'); } }), code('STORAGE_UNAVAILABLE'));
});

test('el bloqueo local libera la cola cuando una operación falla', async () => {
  const order = [];
  const first = withLocalLock('source-test', async () => { order.push(1); throw new Error('fail'); });
  const second = withLocalLock('source-test', async () => { order.push(2); return 42; });
  await assert.rejects(first, /fail/);
  assert.equal(await second, 42);
  assert.deepEqual(order, [1, 2]);
});
