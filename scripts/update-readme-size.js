import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const readme = new URL('../README.md', import.meta.url);
const output = execFileSync(process.execPath, ['scripts/size.js'], {
  cwd: new URL('../', import.meta.url), encoding: 'utf8'
});
const { entries } = JSON.parse(output);
const kb = bytes => (bytes / 1000).toFixed(1) + ' KB';
const rows = [['modern', 'secured-storage/modern'], ['vault', 'secured-storage/vault']]
  .map(([key, label]) => `| \`${label}\` | ${kb(entries[key].gzip)} | ${kb(entries[key].brotli)} |`);
const block = ['<!-- bundle-size:start -->', '| Entry / Entrada | gzip | Brotli |',
  '| --- | ---: | ---: |', ...rows, '<!-- bundle-size:end -->'].join('\n');
const original = await readFile(readme, 'utf8');
const pattern = /<!-- bundle-size:start -->[\s\S]*?<!-- bundle-size:end -->/;
if (!pattern.test(original)) throw new Error('No se encontró la tabla de tamaños.');
const updated = original.replace(pattern, block);
if (process.argv.includes('--check')) {
  if (updated !== original) { console.error('Ejecuta pnpm run size:readme.'); process.exitCode = 1; }
} else if (updated !== original) await writeFile(readme, updated);
