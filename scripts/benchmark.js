import { webcrypto } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createSecureStorage } from '../index.js';

const items = new Map();
const storage = {
  get length() { return items.size; },
  key(i) { return [...items.keys()][i] ?? null; },
  getItem(key) { return items.get(key) ?? null; },
  setItem(key, value) { items.set(key, value); },
  removeItem(key) { items.delete(key); }
};
const store = await createSecureStorage({
  namespace: 'benchmark', passphrase: 'frase exclusiva de benchmark', storage, crypto: webcrypto
});
async function measure(label, operation) {
  const start = performance.now();
  await operation();
  console.log(label + ': ' + (performance.now() - start).toFixed(1) + ' ms');
}
await measure('Escritura inicial', () => store.set('example', { text: 'hola' }));
await measure('Lectura', () => store.get('example'));
await measure('Actualización', () => store.set('example', { text: 'adiós' }));
await measure('Borrado', () => store.delete('example'));
