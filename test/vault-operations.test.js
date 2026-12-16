import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createSecureVault } from 'secured-storage/vault';

function fixture() {
  const data = new Map(), pending = new Map();
  const storage = {
    get length() { return data.size; },
    key(i) { return [...data.keys()][i] ?? null; },
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, value); },
    removeItem(key) { data.delete(key); }
  };
  const locks = { request(name, fn) {
    const next = (pending.get(name) ?? Promise.resolve()).then(fn);
    pending.set(name, next.then(() => {}, () => {}));
    return next;
  } };
  return { namespace: 'operations', storage, locks, crypto: webcrypto };
}
const pass = 'una frase de prueba larga';
const hasCode = code => error => error.code === code;

test('update serializa incrementos entre instancias y conserva null y TTL', async () => {
  const options = fixture();
  const a = await createSecureVault(options), b = await createSecureVault(options);
  try {
    await a.initialize(pass); await b.unlock(pass);
    await Promise.all(Array.from({ length: 20 }, (_, i) =>
      (i % 2 ? a : b).update('count', (value, exists) => (exists ? value : 0) + 1)));
    assert.equal(await a.get('count'), 20);
    await a.set('nullable', null, { ttlMs: 80 });
    assert.equal(await a.update('nullable', (value, exists) => exists && value === null ? 1 : 0), 1);
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(await a.has('nullable'), false);
    await assert.rejects(a.update('count', () => { throw new Error('stop'); }), /stop/);
    assert.equal(await a.get('count'), 20);
  } finally { a.dispose(); b.dispose(); }
});

test('list recorre páginas sin duplicados y rechaza cursores inválidos o antiguos', async () => {
  const vault = await createSecureVault(fixture());
  try {
    await vault.initialize(pass);
    await vault.setMany(Array.from({ length: 7 }, (_, i) => ['key' + i, i]));
    await vault.set('expired', 9, { ttlMs: 1 });
    await new Promise(resolve => setTimeout(resolve, 10));
    const entries = [];
    let cursor = null, pages = 0;
    do {
      const page = await vault.list({ limit: 2, cursor });
      entries.push(...page.entries); cursor = page.nextCursor;
      assert.ok(++pages <= 5);
    } while (cursor);
    assert.deepEqual(entries.sort(), Array.from({ length: 7 }, (_, i) => ['key' + i, i]).sort());
    await assert.rejects(vault.list({ limit: 0 }), hasCode('INVALID_OPTIONS'));
    await assert.rejects(vault.list({ cursor: 'bad' }), hasCode('INVALID_OPTIONS'));
    const first = await vault.list({ limit: 1 });
    await vault.rotatePassphrase(pass);
    await assert.rejects(vault.list({ cursor: first.nextCursor }), hasCode('CONFLICT'));
  } finally { vault.dispose(); }
});

test('Standard Schema valida y transforma antes de escribir lotes', async () => {
  const vault = await createSecureVault(fixture());
  const schema = { '~standard': { version: 1, vendor: 'test', async validate(value) {
    return typeof value === 'string' ? { value: value.trim() } : { issues: [{ message: 'string' }] };
  } } };
  try {
    await vault.initialize(pass);
    await vault.set('a', ' hola ', { schema });
    assert.equal(await vault.get('a'), 'hola');
    await assert.rejects(vault.set('a', 1, { schema }), hasCode('SCHEMA_VALIDATION_FAILED'));
    await assert.rejects(vault.setMany([['b', 'ok'], ['c', 1]], { schema }), hasCode('SCHEMA_VALIDATION_FAILED'));
    assert.equal(await vault.has('b'), false);
    assert.equal(await vault.get('a'), 'hola');
    await assert.rejects(vault.set('a', 'ok', { schema: {} }), hasCode('INVALID_OPTIONS'));
    await assert.rejects(vault.set('a', 'ok', { schema: { '~standard': {
      version: 1, vendor: 'test', validate: () => ({ value: new Date() })
    } } }), hasCode('INVALID_VALUE'));
  } finally { vault.dispose(); }
});
