import { test, expect } from '@playwright/test';

test('Web Crypto cifra y aísla datos en almacenamiento real', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createSecureStorage } = await import('/index.js');
    localStorage.setItem('unrelated', 'keep');
    const options = { namespace: 'browser', passphrase: 'una frase de prueba larga' };
    const store = await createSecureStorage(options);
    await store.set('profile', { name: 'María' });
    const raw = Object.values(localStorage).join(' ');
    const reopened = await createSecureStorage(options);
    const value = await reopened.get('profile');
    const wrong = await createSecureStorage({ ...options, passphrase: 'otra frase de prueba larga' });
    let code;
    try { await wrong.get('profile'); } catch (error) { code = error.code; }
    await store.clear();
    const session = await createSecureStorage({ ...options, driver: 'sessionStorage' });
    await session.set('x', 1);
    return { value, code, plaintext: raw.includes('María'), unrelated: localStorage.getItem('unrelated'), session: await session.get('x') };
  });
  expect(result).toEqual({
    value: { name: 'María' }, code: 'DECRYPTION_FAILED', plaintext: false, unrelated: 'keep', session: 1
  });
});

test('coordina escrituras entre pestañas', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  const write = (tab, key) => tab.evaluate(async key => {
    const { createSecureStorage } = await import('/index.js');
    const store = await createSecureStorage({
      namespace: 'tabs', passphrase: 'una frase de prueba larga', requireWebLocks: true
    });
    await store.set(key, key);
  }, key);
  await Promise.all([write(page, 'a'), write(other, 'b')]);
  const values = await page.evaluate(async () => {
    const { createSecureStorage } = await import('/index.js');
    const store = await createSecureStorage({ namespace: 'tabs', passphrase: 'una frase de prueba larga' });
    return Promise.all([store.get('a'), store.get('b')]);
  });
  expect(values).toEqual(['a', 'b']);
  await other.close();
});

test('la API heredada impide nuevas escrituras', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { SecuredStorage, createSecureStorage } = await import('/index.js');
    localStorage.setItem('unrelated', 'keep');
    let blocked = false;
    try { SecuredStorage.initalize(); } catch { blocked = true; }
    const modern = await createSecureStorage({ namespace: 'new', passphrase: 'una frase de prueba larga' });
    await modern.set('old', 'modern');
    return { blocked, modern: await modern.get('old'), unrelated: localStorage.getItem('unrelated') };
  });
  expect(result).toEqual({ blocked: true, modern: 'modern', unrelated: 'keep' });
});

test('la entrada moderna distribuida funciona sin cargar la heredada', async ({ page }) => {
  const requested = [];
  page.on('request', request => requested.push(new URL(request.url()).pathname));
  await page.goto('/');
  const value = await page.evaluate(async () => {
    const { createSecureStorage } = await import('/dist/modern.js');
    const store = await createSecureStorage({ namespace: 'dist', passphrase: 'una frase de prueba larga' });
    await store.set('x', 42);
    return store.get('x');
  });
  expect(value).toBe(42);
  expect(requested).toContain('/dist/modern.js');
  expect(requested).not.toContain('/dist/legacy.js');
});
