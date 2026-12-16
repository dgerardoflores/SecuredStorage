import { test, expect } from '@playwright/test';

test('IndexedDB coordina actualizaciones y pagina registros privados', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { createSecureVault } = await import('/dist/vault.js');
    const options = { namespace: 'operations-' + crypto.randomUUID(), driver: 'indexedDB' };
    const a = await createSecureVault(options), b = await createSecureVault(options);
    try {
      await a.initialize('una frase de prueba larga');
      await b.unlock('una frase de prueba larga');
      await Promise.all(Array.from({ length: 10 }, (_, i) =>
        (i % 2 ? a : b).update('count', value => (value ?? 0) + 1)));
      const schema = { '~standard': { version: 1, vendor: 'test', validate: value => ({ value: String(value) }) } };
      await a.set('name', 123, { schema });
      await a.set('other', true);
      const entries = [];
      let cursor = null;
      do {
        const page = await b.list({ limit: 1, cursor });
        entries.push(...page.entries); cursor = page.nextCursor;
      } while (cursor);
      return entries.sort(([a], [b]) => a.localeCompare(b));
    } finally { a.dispose(); b.dispose(); }
  });
  expect(result).toEqual([['count', 10], ['name', '123'], ['other', true]]);
});
