import test from 'node:test';
import assert from 'node:assert/strict';
import { observeVault } from 'secured-storage/observe';

test('la observación descarta lecturas pendientes al bloquear y al destruir', async () => {
  let listener, resolveRead, reads = 0, unsubscribes = 0;
  const vault = {
    get() { reads++; return new Promise(resolve => { resolveRead = resolve; }); },
    subscribe(fn) { listener = fn; return () => { unsubscribes++; }; }
  };
  const states = [];
  const observer = observeVault(vault, 'key', state => states.push(state));
  listener({ type: 'lock' });
  resolveRead('secreto');
  await Promise.resolve();
  assert.deepEqual(states.at(-1), { value: null, loading: false, error: null });
  listener({ type: 'unlock' });
  const pending = resolveRead;
  observer.dispose();
  observer.dispose();
  const count = states.length;
  pending('secreto');
  await observer.refresh();
  assert.equal(states.length, count);
  assert.equal(reads, 2);
  assert.equal(unsubscribes, 1);
});

test('la observación informa errores de lectura y permite reintentar', async () => {
  let fail = true;
  const states = [];
  const observer = observeVault({
    async get() { if (fail) throw new Error('fallo'); return 'ok'; },
    subscribe() { return () => {}; }
  }, 'key', state => states.push(state));
  await Promise.resolve();
  assert.equal(states.at(-1).error.message, 'fallo');
  fail = false;
  await observer.refresh();
  assert.deepEqual(states.at(-1), { value: 'ok', loading: false, error: null });
  observer.dispose();
});
