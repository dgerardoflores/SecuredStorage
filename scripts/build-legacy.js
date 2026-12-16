import { build } from 'esbuild';

await build({
  entryPoints: ['legacy-src/crypto.js'],
  outfile: 'src/legacy/crypto.bundle.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'eof'
});
