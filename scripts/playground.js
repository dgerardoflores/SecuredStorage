import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const routes = new Map([
  ['/', ['docs/playground.html', 'text/html; charset=utf-8']],
  ['/playground.js', ['docs/playground.js', 'text/javascript']],
  ['/playground.css', ['docs/playground.css', 'text/css']],
  ['/dist/vault.js', ['dist/vault.js', 'text/javascript']]
]);
createServer(async (request, response) => {
  const route = routes.get(new URL(request.url, 'http://localhost').pathname);
  if (!route) { response.writeHead(404).end(); return; }
  try {
    const data = await readFile(route[0]);
    response.writeHead(200, {
      'content-type': route[1], 'cache-control': 'no-store',
      'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    });
    response.end(data);
  } catch { response.writeHead(500).end(); }
}).listen(4174, '127.0.0.1', () => console.log('Playground local en http://localhost:4174'));
