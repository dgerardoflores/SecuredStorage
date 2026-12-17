import { build } from 'esbuild';

export const rootEntry = "export { createSecureStorage, SecureStorageError } from './modern.js';\n" +
  "export { SecuredStorage, TypesStorages } from './legacy.js';\n";

// Keep modern and legacy independent. Modern consumers never download legacy crypto.
export function buildBundles(write) {
  return build({
    entryPoints: {
      modern: 'modern.js', legacy: 'legacy.js', vault: 'vault.js', 'dom-storage': 'dom-storage.js', storagera: 'storagera.js',
      react: 'react.js', vue: 'vue.js', angular: 'angular.js', observe: 'src/vault/observe.js',
      diagnostics: 'diagnostics.js', worker: 'worker.js', 'vault-worker': 'vault-worker.js'
    },
    outdir: 'dist',
    bundle: true,
    splitting: false,
    format: 'esm',
    platform: 'browser',
    external: ['react', 'vue', '@angular/core'],
    target: 'es2020',
    minify: true,
    legalComments: 'eof',
    write
  });
}
