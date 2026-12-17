import { spawn } from 'node:child_process';
import { chromium, expect } from '@playwright/test';

const server = spawn(process.execPath, ['examples/server.js'], {
  env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  const origin = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('El servidor no inició.')), 15000);
    server.on('error', reject);
    server.on('exit', code => reject(new Error('Servidor cerrado: ' + code)));
    server.stdout.on('data', data => {
      const match = /http:\/\/127\.0\.0\.1:\d+/.exec(String(data));
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
  });
  browser = await chromium.launch();
  for (const name of ['js', 'react', 'vue', 'angular']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(origin + '/demo/' + name);
      await expect(page.locator('#view')).toHaveText('Bóveda bloqueada', { timeout: 15000 });
      const password = page.locator('#passphrase');
      const phrase = 'frase de prueba para ejemplos';
      await password.fill(phrase);
      await page.getByRole('button', { name: 'Crear bóveda' }).click();
      await expect(page.locator('#status')).toHaveText('Bóveda desbloqueada');
      await page.getByRole('button', { name: 'Cambiar tema' }).click();
      await expect(page.locator('#view')).toHaveText('dark');
      await page.getByRole('button', { name: 'Bloquear', exact: true }).click();
      await expect(page.locator('#view')).toHaveText('Bóveda bloqueada');
      await page.reload();
      await expect(page.locator('#view')).toHaveText('Bóveda bloqueada');
      await password.fill(phrase);
      await page.getByRole('button', { name: 'Desbloquear' }).click();
      await expect(page.locator('#view')).toHaveText('dark');
      if (errors.length) throw new Error(name + ': ' + errors.join(', '));
      console.log('Ejemplo correcto: ' + name);
    } finally { await context.close(); }
  }
} finally {
  await browser?.close();
  server.kill();
}
