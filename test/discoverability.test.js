import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('el índice para agentes enlaza documentación incluida en el paquete', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const index = await read('llms.txt');
  assert.match(index, /^# secured-storage\n/);
  assert.ok(pkg.files.includes('llms.txt'));
  const links = [...index.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map(match => match[1]);
  assert.ok(links.length > 0);
  for (const path of links) {
    await access(new URL(path, root));
    assert.ok(path === 'README.md' || pkg.files.some(file => file === path || (file.endsWith('/') && path.startsWith(file))), path);
  }
});

test('los imports de la guía inglesa existen en la distribución', async () => {
  const guide = await read('docs/quickstart-en.md');
  const imports = [...guide.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)];
  assert.ok(imports.length > 0);
  for (const [, names, specifier] of imports) {
    const exports = await import(specifier);
    for (const name of names.split(',').map(value => value.trim()).filter(Boolean)) {
      assert.ok(name in exports, `${specifier} no exporta ${name}`);
    }
  }
});
