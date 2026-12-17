import { createServer } from 'node:http';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const environments = ['js', 'react', 'vue', 'angular'];
const port = Number(process.env.PORT ?? 4175);
const bundles = new Map();

function documentFor(environment) {
  const links = environments.map(name => `<a href="/demo/${name}">${name}</a>`).join(' · ');
  const demo = environment ? `
    <h1>SecuredStorage · ${environment}</h1>
    <form id="session">
      <label>Contraseña <input id="passphrase" type="password" minlength="12" autocomplete="off" required></label>
      <button name="action" value="initialize">Crear bóveda</button>
      <button name="action" value="unlock">Desbloquear</button>
    </form>
    <button id="lock" type="button">Bloquear</button>
    <button id="theme" type="button">Cambiar tema</button>
    <p id="status" role="status">Bóveda bloqueada</p>
    <div id="view"></div>
    <script type="module" src="/bundle/${environment}.js"></script>` : '<h1>Ejemplos de SecuredStorage</h1>';
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>SecuredStorage</title>
    <body><nav>${links}</nav>${demo}</body></html>`;
}

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(documentFor());
    return;
  }
  const page = /^\/demo\/(js|react|vue|angular)$/.exec(path);
  if (page) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(documentFor(page[1]));
    return;
  }
  const bundle = /^\/bundle\/(js|react|vue|angular)\.js$/.exec(path);
  if (!bundle) { response.writeHead(404).end(); return; }
  try {
    if (!bundles.has(bundle[1])) {
      bundles.set(bundle[1], build({
        absWorkingDir: root, entryPoints: ['examples/' + bundle[1] + '.js'],
        bundle: true, platform: 'browser', format: 'esm', write: false,
        define: { 'process.env.NODE_ENV': '"development"' }
      }).then(result => result.outputFiles[0].contents).catch(error => {
        bundles.delete(bundle[1]); throw error;
      }));
    }
    const body = await bundles.get(bundle[1]);
    response.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end(body);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', function () { console.log('Ejemplos en http://127.0.0.1:' + this.address().port); });
