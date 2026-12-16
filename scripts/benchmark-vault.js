import { webcrypto } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createSecureStorage } from '../modern.js';
import { createSecureVault } from '../vault.js';

const data = new Map();
const storage = {
  get length() { return data.size; },
  key(i) { return [...data.keys()][i] ?? null; },
  getItem(key) { return data.get(key) ?? null; },
  setItem(key, value) { data.set(key, String(value)); },
  removeItem(key) { data.delete(key); }
};
const passphrase = 'frase exclusiva de benchmark';
const modern = await createSecureStorage({ namespace: 'benchmark', passphrase, storage, crypto: webcrypto });
const vault = await createSecureVault({ namespace: 'benchmark', storage, crypto: webcrypto, requireWebLocks: false });
async function measure(label, operation) {
  const start = performance.now();
  await operation();
  console.log(label + ': ' + (performance.now() - start).toFixed(1) + ' ms');
}
await measure('Inicializar bóveda', () => vault.initialize(passphrase));
await measure('Abrir sesión', async () => { vault.lock(); await vault.unlock(passphrase); });
for (const [name, store] of [['API moderna', modern], ['Bóveda', vault]]) {
  await measure(name + ', 5 escrituras y 5 lecturas', async () => {
    for (let i = 0; i < 5; i++) {
      await store.set('item-' + i, { value: i });
      await store.get('item-' + i);
    }
  });
}
vault.dispose();
