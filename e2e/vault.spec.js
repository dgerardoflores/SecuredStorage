import { test, expect } from '@playwright/test';

for (const driver of ['localStorage', 'indexedDB']) {
  test('bóveda, rotación y TTL con ' + driver, async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async driver => {
      const { createSecureVault } = await import('/dist/vault.js');
      const vault = await createSecureVault({ namespace: 'browser-' + driver, driver });
      const pass = 'una frase anterior larga', next = 'una frase nueva y larga';
      await vault.initialize(pass);
      await vault.setMany([['a', 1], ['null', null]]);
      await vault.set('temp', 2, { ttlMs: 1 });
      await new Promise(resolve => setTimeout(resolve, 20));
      const expired = !await vault.has('temp');
      const removed = await vault.pruneExpired();
      await vault.rotatePassphrase(next);
      vault.lock();
      let wrong;
      try { await vault.unlock(pass); } catch (error) { wrong = error.code; }
      await vault.unlock(next);
      const value = await vault.get('a'), hasNull = await vault.has('null');
      await vault.clear();
      vault.dispose();
      return { expired, removed, wrong, value, hasNull };
    }, driver);
    expect(result).toEqual({ expired: true, removed: 1, wrong: 'UNLOCK_FAILED', value: 1, hasNull: true });
  });
}

test('sincroniza cambios y bloqueo entre pestañas', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  const setup = async tab => tab.evaluate(async () => {
    const { createSecureVault } = await import('/dist/vault.js');
    window.vault = await createSecureVault({ namespace: 'tabs-vault', driver: 'indexedDB' });
    window.events = [];
    window.vault.subscribe(event => window.events.push(event.type));
  });
  await Promise.all([setup(page), setup(other)]);
  await page.evaluate(() => window.vault.initialize('una frase anterior larga'));
  await other.evaluate(() => window.vault.unlock('una frase anterior larga'));
  await page.evaluate(() => window.vault.set('a', 'valor'));
  await expect.poll(() => other.evaluate(() => window.events.includes('set'))).toBe(true);
  expect(await other.evaluate(() => window.vault.get('a'))).toBe('valor');
  await page.evaluate(() => window.vault.rotatePassphrase('una frase nueva y larga'));
  await expect.poll(() => other.evaluate(() => window.vault.isLocked())).toBe(true);
  await page.evaluate(() => window.vault.dispose());
  await other.evaluate(() => window.vault.dispose());
  await other.close();
});

test('IndexedDB conserva datos al cerrar y reabrir la bóveda', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createSecureVault } = await import('/dist/vault.js');
    const options = { namespace: 'persistencia-indexeddb', driver: 'indexedDB' };
    const passphrase = 'frase de prueba persistente';
    const first = await createSecureVault(options);
    await first.initialize(passphrase);
    await first.setMany([['perfil', { nombre: 'Ana' }], ['vacio', null]]);
    first.dispose();

    const reopened = await createSecureVault(options);
    const startsLocked = reopened.isLocked();
    await reopened.unlock(passphrase);
    const values = await reopened.getMany(['perfil', 'vacio', 'ausente']);
    const hasNull = await reopened.has('vacio');
    const separate = await createSecureVault({ ...options, namespace: 'otro-namespace' });
    await separate.initialize(passphrase);
    const isolated = !await separate.has('perfil');
    await reopened.clear();
    reopened.dispose();
    separate.dispose();
    return { startsLocked, values, hasNull, isolated };
  });
  expect(result).toEqual({
    startsLocked: true, values: [{ nombre: 'Ana' }, null, null], hasNull: true, isolated: true
  });
});
