import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end('<!doctype html><title>SecuredStorage tests</title>');
    return;
  }
  if (path === '/framework-fixture.js') {
    try {
      const result = await build({
        entryPoints: [resolve(root, 'e2e/framework-fixture.js')], bundle: true,
        platform: 'browser', format: 'esm', write: false,
        define: { 'process.env.NODE_ENV': '"production"' },
        ...(process.env.FRAMEWORK_FIXTURE_ROOT ? {
          plugins: [{
            name: 'framework-fixture-root',
            setup(build) {
              build.onResolve({ filter: /^(react|react-dom|vue|@angular\/core|rxjs)(\/.*)?$/ }, args => {
                if (args.pluginData?.fixtureResolved) return;
                return build.resolve(args.path, {
                  resolveDir: dirname(process.env.FRAMEWORK_FIXTURE_ROOT),
                  kind: args.kind, pluginData: { fixtureResolved: true }
                });
              });
            }
          }]
        } : {})
      });
      response.writeHead(200, { 'content-type': 'text/javascript' });
      response.end(result.outputFiles[0].contents);
    } catch {
      response.writeHead(500).end();
    }
    return;
  }
  if (path !== '/index.js' && !['/dist/index.js', '/dist/modern.js', '/dist/legacy.js', '/dist/vault.js', '/dist/worker.js', '/dist/vault-worker.js', '/dist/diagnostics.js', '/worker-fixture.js'].includes(path) &&
      !(path.startsWith('/src/') && path.endsWith('.js') && !path.includes('..'))) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(path === '/worker-fixture.js' ? resolve(root, 'e2e/worker-fixture.js') : resolve(root, '.' + path));
    response.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(4173, '127.0.0.1');
