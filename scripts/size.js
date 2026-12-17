import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { build } from 'esbuild';
import { buildBundles, rootEntry } from './dist-config.js';

const result = await buildBundles(false);
const resources = new Map(result.outputFiles.map(file => [file.path.split(/[\\/]/).pop(), file.contents]));
resources.set('index.js', Buffer.from(rootEntry));

function measure(bytes) {
  return {
    raw: bytes.length,
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length
  };
}
const files = Object.fromEntries([...resources].map(([name, bytes]) => [name, measure(bytes)]));
function total(names) {
  const sum = { raw: 0, gzip: 0, brotli: 0, requests: names.length };
  for (const name of names) {
    if (!files[name]) throw new Error('Missing bundle: ' + name);
    for (const metric of ['raw', 'gzip', 'brotli']) sum[metric] += files[name][metric];
  }
  return sum;
}
const entries = {
  domStorage: total(['dom-storage.js']),
  storagera: total(['storagera.js']),
  modern: total(['modern.js']),
  legacy: total(['legacy.js']),
  vault: total(['vault.js']),
  react: total(['react.js']),
  vue: total(['vue.js']),
  angular: total(['angular.js']),
  observe: total(['observe.js']),
  diagnostics: total(['diagnostics.js']),
  worker: total(['worker.js']),
  vaultWorker: total(['vault-worker.js']),
  index: total(['index.js', 'modern.js', 'legacy.js'])
};
console.log(JSON.stringify({ files, entries }, null, 2));

if (process.argv.includes('--check')) {
  // Byte budgets for individually compressed HTTP resources.
  const budgets = {
    domStorage: { raw: 1600, gzip: 850, brotli: 750 },
    storagera: { raw: 1600, gzip: 850, brotli: 750 },
    modern: { raw: 7500, gzip: 3200, brotli: 2900 },
    legacy: { raw: 22000, gzip: 8000, brotli: 7000 },
    vault: { raw: 26500, gzip: 9000, brotli: 8100 },
    react: { raw: 1200, gzip: 650, brotli: 600 },
    vue: { raw: 1200, gzip: 650, brotli: 600 },
    angular: { raw: 1200, gzip: 650, brotli: 600 },
    observe: { raw: 1200, gzip: 650, brotli: 600 },
    diagnostics: { raw: 3000, gzip: 1500, brotli: 1300 },
    worker: { raw: 3500, gzip: 1700, brotli: 1500 },
    vaultWorker: { raw: 28000, gzip: 9500, brotli: 8600 },
    index: { raw: 30000, gzip: 11500, brotli: 10000 }
  };
  for (const [entry, limits] of Object.entries(budgets)) {
    for (const [metric, limit] of Object.entries(limits)) {
      if (entries[entry][metric] > limit) {
        throw new Error(entry + ' exceeds ' + metric + ' budget of ' + limit + ' bytes');
      }
    }
  }
  // A modern-only root import must also tree-shake the legacy bundle.
  const consumer = await build({
    stdin: {
      contents: "import { createSecureStorage } from 'secured-storage'; globalThis.openStorage = createSecureStorage;",
      resolveDir: process.cwd()
    },
    bundle: true, minify: true, platform: 'browser', format: 'esm', write: false, metafile: true
  });
  for (const output of Object.values(consumer.metafile.outputs)) {
    for (const [name, input] of Object.entries(output.inputs)) {
      if (name.replaceAll('\\', '/').endsWith('dist/legacy.js') && input.bytesInOutput > 0) {
        throw new Error('The modern-only root import includes the legacy bundle.');
      }
    }
  }
}
