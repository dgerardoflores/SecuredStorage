import { createSecureVault } from './src/vault/createSecureVault.js';

const methods = new Set([
  'initialize', 'unlock', 'lock', 'rotatePassphrase', 'get', 'has', 'set', 'delete',
  'clear', 'pruneExpired', 'keys', 'list', 'setMany', 'getMany', 'exportEncrypted', 'importEncrypted',
  'createCheckpoint', 'verifyCheckpoint'
]);

/** Install once inside a dedicated module worker. Only IndexedDB is supported. */
export function installVaultWorker(scope = globalThis) {
  let vault, queue = Promise.resolve();
  function send(message) { scope.postMessage(message); }
  async function handle(message) {
    const { id, method, args } = message ?? {};
    if (!Number.isSafeInteger(id) || !Array.isArray(args)) return;
    try {
      let result;
      if (method === 'open') {
        if (vault) throw Object.assign(new Error('La bóveda ya está abierta.'), { code: 'INVALID_OPTIONS' });
        vault = await createSecureVault({ namespace: args[0], driver: 'indexedDB' });
        vault.subscribe(event => send({ event, locked: vault.isLocked() }));
      } else {
        if (!vault) throw Object.assign(new Error('Abre la bóveda primero.'), { code: 'NOT_INITIALIZED' });
        if (method === 'dispose') { vault.dispose(); vault = null; }
        else if (methods.has(method)) result = await vault[method](...args);
        else throw Object.assign(new Error('Operación inválida.'), { code: 'INVALID_OPTIONS' });
      }
      send({ id, result, locked: vault ? vault.isLocked() : true });
    } catch (error) {
      send({ id, error: { code: error?.code ?? 'WORKER_ERROR', message: error?.message ?? 'Error del worker.' },
        locked: vault ? vault.isLocked() : true });
    }
  }
  scope.addEventListener('message', event => {
    queue = queue.then(() => handle(event.data)).catch(() => {});
  });
}
