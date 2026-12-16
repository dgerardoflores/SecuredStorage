// These checks do not open databases or request permission.
function safely(read) {
  try { return read(); } catch { return undefined; }
}
export async function getStorageDiagnostics() {
  const storage = safely(() => globalThis.navigator?.storage);
  const capabilities = {
    secureContext: typeof globalThis.isSecureContext === 'boolean' ? globalThis.isSecureContext : null,
    webCrypto: !!safely(() => globalThis.crypto?.subtle),
    indexedDB: !!safely(() => globalThis.indexedDB),
    webLocks: typeof safely(() => globalThis.navigator?.locks?.request) === 'function',
    workers: typeof safely(() => globalThis.Worker) === 'function',
    estimate: typeof safely(() => storage?.estimate) === 'function',
    persist: typeof safely(() => storage?.persist) === 'function'
  };
  let estimate = null, persisted = null;
  const issues = [];
  for (const [name, available] of Object.entries(capabilities)) {
    if (available === false) issues.push(name + '_unavailable');
  }
  if (capabilities.estimate) {
    try {
      const result = await storage.estimate();
      estimate = { usage: result.usage ?? null, quota: result.quota ?? null };
    } catch { issues.push('estimate_failed'); }
  }
  if (typeof safely(() => storage?.persisted) === 'function') {
    try { persisted = await storage.persisted(); } catch { issues.push('persisted_failed'); }
  }
  return { capabilities, estimate, persisted, issues };
}
// Call explicitly in response to a user action when durable local data is needed.
export async function requestPersistentStorage() {
  const storage = safely(() => globalThis.navigator?.storage);
  if (typeof safely(() => storage?.persist) !== 'function') return 'unavailable';
  try { return await storage.persist() ? 'granted' : 'denied'; }
  catch { return 'error'; }
}
