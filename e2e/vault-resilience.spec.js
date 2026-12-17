import { test, expect } from '@playwright/test';

for (const driver of ['localStorage', 'indexedDB']) {
  test('actualizaciones atómicas concurrentes en dos pestañas: ' + driver, async ({ page, context }) => {
    const other = await context.newPage();
    await Promise.all([page.goto('/'), other.goto('/')]);
    const namespace = 'concurrent-' + Date.now();
    const open = tab => tab.evaluate(async ({ driver, namespace }) => {
      const { createSecureVault } = await import('/dist/vault.js');
      window.events = [];
      window.vault = await createSecureVault({ driver, namespace });
      window.vault.subscribe(event => window.events.push(event));
    }, { driver, namespace });
    try {
      await Promise.all([open(page), open(other)]);
      await page.evaluate(() => window.vault.initialize('una frase de prueba larga'));
      await other.evaluate(() => window.vault.unlock('una frase de prueba larga'));
      const increment = tab => tab.evaluate(async () => {
        for (let i = 0; i < 8; i++) await window.vault.update('count', value => (value ?? 0) + 1);
      });
      await Promise.all([increment(page), increment(other)]);
      await expect.poll(() => page.evaluate(() => window.vault.get('count')), { timeout: 5000 }).toBe(16);
      await expect.poll(() => other.evaluate(() => window.vault.get('count')), { timeout: 5000 }).toBe(16);
      await expect.poll(() => other.evaluate(() => window.events.filter(e => e.type === 'set' && e.key === 'count').length))
        .toBe(16);
    } finally {
      await Promise.all([page, other].map(tab => tab.evaluate(() => window.vault?.dispose())));
      await other.close();
    }
  });
}

test('un fallo de cuota en una transacción IndexedDB revierte el lote', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createSecureVault } = await import('/dist/vault.js');
    const vault = await createSecureVault({ namespace: 'quota-' + Date.now(), driver: 'indexedDB' });
    await vault.initialize('una frase de prueba larga');
    const events = [];
    vault.subscribe(event => events.push(event));
    const put = IDBObjectStore.prototype.put;
    let writes = 0, code;
    try {
      IDBObjectStore.prototype.put = function (...args) {
        if (++writes === 2) throw new DOMException('quota', 'QuotaExceededError');
        return put.apply(this, args);
      };
      try { await vault.setMany([['a', 1], ['b', 2]]); } catch (error) { code = error.code; }
    } finally { IDBObjectStore.prototype.put = put; }
    try { return { code, values: await vault.getMany(['a', 'b']), events: [...events] }; }
    finally { vault.dispose(); }
  });
  expect(result).toEqual({ code: 'QUOTA_EXCEEDED', values: [null, null], events: [] });
});

test('IndexedDB pagina y limpia una bóveda grande', async ({ page }) => {
  const count = Number(process.env.VAULT_SCALE_RECORDS ?? 1200);
  if (!Number.isSafeInteger(count) || count < 1 || count > 100000) throw new Error('Escala inválida');
  test.setTimeout(Math.max(90000, count * 300));
  await page.goto('/');
  const result = await page.evaluate(async count => {
    const { createSecureVault } = await import('/dist/vault.js');
    const vault = await createSecureVault({ namespace: 'scale-' + Date.now(), driver: 'indexedDB' });
    try {
      await vault.initialize('una frase de prueba larga');
      for (let start = 0; start < count; start += 200) {
        await vault.setMany(Array.from({ length: Math.min(200, count - start) }, (_, i) => ['k' + (start + i), start + i]));
      }
      const keys = new Set();
      let cursor = null, pages = 0;
      do {
        const page = await vault.list({ limit: 100, cursor });
        for (const [key] of page.entries) keys.add(key);
        cursor = page.nextCursor;
        if (++pages > Math.ceil(count / 100) + 1) throw new Error('Cursor sin progreso');
      } while (cursor);
      await vault.clear();
      return { count: keys.size, pages, remaining: (await vault.keys()).length };
    } finally { vault.dispose(); }
  }, count);
  expect(result).toEqual({ count, pages: Math.ceil(count / 100), remaining: 0 });
});

test('localStorage conserva cambios y borrados entre actualizaciones de dos pestañas', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  const namespace = 'journal-' + Date.now();
  const open = tab => tab.evaluate(async namespace => {
    const { createSecureVault } = await import('/dist/vault.js');
    window.vault = await createSecureVault({ namespace, driver: 'localStorage' });
  }, namespace);
  try {
    await Promise.all([open(page), open(other)]);
    await page.evaluate(() => window.vault.initialize('una frase de prueba larga'));
    await other.evaluate(() => window.vault.unlock('una frase de prueba larga'));
    await page.evaluate(() => window.vault.set('count', 10));
    expect(await other.evaluate(() => window.vault.update('count', n => n + 1))).toBe(11);
    await page.evaluate(() => window.vault.delete('count'));
    expect(await other.evaluate(() => window.vault.update('count', n => (n ?? 0) + 1))).toBe(1);
    expect(await page.evaluate(() => window.vault.get('count'))).toBe(1);
  } finally {
    await Promise.all([page, other].map(tab => tab.evaluate(() => window.vault?.dispose())));
    await other.close();
  }
});
