import { VaultError } from './src/vault/errors.js';

/** Takes ownership of a dedicated Worker running installVaultWorker(). */
export async function createWorkerVault(worker, namespace) {
  if (!worker || typeof worker.postMessage !== 'function' || typeof worker.addEventListener !== 'function' ||
      typeof worker.terminate !== 'function') throw new VaultError('INVALID_OPTIONS', 'Worker inválido.');
  let nextId = 0, locked = true, closed = false;
  const pending = new Map(), listeners = new Set();
  function emit(event) {
    for (const listener of listeners) {
      try { listener(Object.freeze({ ...event })); } catch { /* Isolate subscribers. */ }
    }
  }
  function stop(error) {
    if (closed) return;
    closed = true; locked = true;
    worker.removeEventListener('message', onMessage);
    worker.removeEventListener('error', onError);
    worker.removeEventListener('messageerror', onError);
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    emit({ type: 'lock' }); listeners.clear();
    worker.terminate();
  }
  function onError() { stop(new VaultError('WORKER_ERROR', 'El worker dejó de responder.')); }
  function onMessage(event) {
    const message = event.data;
    if (!message) return;
    if (typeof message.locked === 'boolean') locked = message.locked;
    if (message.event) { emit(message.event); return; }
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new VaultError(message.error.code, message.error.message));
    else request.resolve(message.result);
  }
  worker.addEventListener('message', onMessage);
  worker.addEventListener('error', onError);
  worker.addEventListener('messageerror', onError);
  function call(method, args) {
    if (closed) return Promise.reject(new VaultError('DISPOSED', 'La bóveda se cerró.'));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      try { worker.postMessage({ id, method, args }); }
      catch (cause) { pending.delete(id); reject(new VaultError('INVALID_OPTIONS', 'Mensaje inválido.', { cause })); }
    });
  }
  let timeout;
  try {
    await Promise.race([
      call('open', [namespace]),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new VaultError('WORKER_ERROR', 'El worker no respondió al abrir.')), 30000);
      })
    ]);
  } catch (error) { stop(error); throw error; }
  finally { clearTimeout(timeout); }
  const api = {
    isLocked() { return locked; },
    terminate() { stop(new VaultError('DISPOSED', 'La bóveda se cerró.')); },
    subscribe(listener) {
      if (closed) throw new VaultError('DISPOSED', 'La bóveda se cerró.');
      if (typeof listener !== 'function') throw new VaultError('INVALID_OPTIONS', 'Observador inválido.');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async dispose() {
      if (closed) return;
      try { await call('dispose', []); }
      finally { stop(new VaultError('DISPOSED', 'La bóveda se cerró.')); }
    }
  };
  for (const method of [
    'initialize', 'unlock', 'lock', 'rotatePassphrase', 'get', 'has', 'set', 'delete',
    'clear', 'pruneExpired', 'keys', 'list', 'setMany', 'getMany', 'exportEncrypted', 'importEncrypted',
  'createCheckpoint', 'verifyCheckpoint'
  ]) api[method] = (...args) => call(method, args);
  return Object.freeze(api);
}
export { VaultError } from './src/vault/errors.js';
