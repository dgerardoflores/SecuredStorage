import { test, expect } from '@playwright/test';

test('diagnóstico de almacenamiento sin solicitar permisos', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { getStorageDiagnostics } = await import('/dist/diagnostics.js');
    const d = await getStorageDiagnostics();
    return { crypto: d.capabilities.webCrypto, idb: d.capabilities.indexedDB,
      locks: d.capabilities.webLocks, issues: Array.isArray(d.issues) };
  });
  expect(result).toEqual({ crypto: true, idb: true, locks: true, issues: true });
});

test('bóveda IndexedDB en worker y persistencia tras cerrar', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createWorkerVault } = await import('/dist/worker.js');
    const create = () => createWorkerVault(new Worker('/worker-fixture.js', { type: 'module' }), 'worker-test');
    const first = await create();
    await first.initialize('una frase segura de prueba');
    await first.setMany([['a', 1], ['b', null]]);
    await first.lock();
    const locked = first.isLocked();
    await first.dispose();
    const second = await create();
    await second.unlock('una frase segura de prueba');
    const values = await second.getMany(['a', 'b']);
    const keys = await second.keys();
    await second.clear();
    second.terminate();
    return { locked, values, keys };
  });
  expect(result).toEqual({ locked: true, values: [1, null], keys: ['a', 'b'] });
});

test('sincroniza una bóveda en worker con la pestaña', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createWorkerVault } = await import('/dist/worker.js');
    const { createSecureVault } = await import('/dist/vault.js');
    const worker = await createWorkerVault(new Worker('/worker-fixture.js', { type: 'module' }), 'worker-sync');
    const main = await createSecureVault({ namespace: 'worker-sync', driver: 'indexedDB' });
    const waitFor = (vault, type) => new Promise(resolve => {
      const off = vault.subscribe(event => { if (event.type === type) { off(); resolve(); } });
    });
    await main.initialize('una frase segura de prueba');
    await worker.unlock('una frase segura de prueba');
    const changed = waitFor(main, 'set');
    await worker.set('a', 7);
    await changed;
    const value = await main.get('a');
    const locked = waitFor(worker, 'lock');
    main.lock();
    await locked;
    const state = worker.isLocked();
    await main.unlock('una frase segura de prueba');
    await main.clear();
    main.dispose();
    await worker.dispose();
    return { value, state };
  });
  expect(result).toEqual({ value: 7, state: true });
});
