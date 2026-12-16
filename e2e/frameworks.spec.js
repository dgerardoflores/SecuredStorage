import { test, expect } from '@playwright/test';

test('React, Vue y Angular reciben cambios y limpian al bloquear', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => import('/framework-fixture.js'));
  await expect(page.locator('#react-value')).toHaveText('inicial');
  await expect(page.locator('#vue-value')).toHaveText('inicial');
  await expect.poll(() => page.evaluate(() => window.frameworkFixture.angularValue())).toBe('inicial');
  await page.evaluate(() => window.frameworkFixture.set('nuevo'));
  await expect(page.locator('#react-value')).toHaveText('nuevo');
  await expect(page.locator('#vue-value')).toHaveText('nuevo');
  await expect.poll(() => page.evaluate(() => window.frameworkFixture.angularValue())).toBe('nuevo');
  await page.evaluate(() => window.frameworkFixture.lock());
  await expect(page.locator('#react-value')).toHaveText('null');
  await expect(page.locator('#vue-value')).toHaveText('null');
  await expect.poll(() => page.evaluate(() => window.frameworkFixture.angularValue())).toBe(null);
  await page.evaluate(() => window.frameworkFixture.dispose());
});

test('React oculta el valor anterior al cambiar de clave', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => import('/framework-fixture.js'));
  await expect(page.locator('#react-value')).toHaveText('inicial');
  const renders = await page.evaluate(() => window.frameworkFixture.switchKey());
  expect(renders.length).toBeGreaterThan(0);
  expect(renders.every(render => render.value === null)).toBe(true);
  await page.evaluate(() => window.frameworkFixture.resolveOther());
  await expect(page.locator('#react-value')).toHaveText('otro');
  await page.evaluate(() => window.frameworkFixture.dispose());
});

test('Vue sigue claves reactivas y los adaptadores liberan sus suscripciones', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => import('/framework-fixture.js'));
  await expect(page.locator('#vue-value')).toHaveText('inicial');
  await page.evaluate(() => window.frameworkFixture.switchVueKey());
  await expect(page.locator('#vue-value')).toHaveText('null');
  await page.evaluate(() => window.frameworkFixture.resolveOther());
  await expect(page.locator('#vue-value')).toHaveText('otro');
  await page.evaluate(() => window.frameworkFixture.dispose());
  await expect.poll(() => page.evaluate(() => window.frameworkFixture.listenerCount())).toBe(0);
});
