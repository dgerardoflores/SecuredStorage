import { createSecureVault } from '/dist/vault.js';

const el = id => document.getElementById(id);
const vault = await createSecureVault({ namespace: 'secured-storage-playground', driver: 'indexedDB' });
const show = value => { el('output').textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2); };
vault.subscribe(event => {
  if (event.type === 'lock') {
    el('value').value = '';
    show('Bóveda bloqueada.');
  }
});
function action(id, operation) {
  el(id).addEventListener('click', async () => {
    try { const result = await operation(); show(result ?? 'Listo.'); }
    catch (error) { show(error.code ?? 'Operación inválida.'); }
    finally { el('pass').value = ''; el('next').value = ''; }
  });
}
action('init', () => vault.initialize(el('pass').value));
action('unlock', () => vault.unlock(el('pass').value));
action('lock', () => { vault.lock(); return 'Bóveda bloqueada.'; });
action('rotate', () => vault.rotatePassphrase(el('next').value));
action('set', () => {
  const ttl = el('ttl').value;
  return vault.set(el('key').value, JSON.parse(el('value').value), ttl ? { ttlMs: Number(ttl) * 1000 } : {});
});
action('get', async () => JSON.stringify(await vault.get(el('key').value), null, 2));
action('delete', () => vault.delete(el('key').value));
action('keys', () => vault.keys());
action('prune', () => vault.pruneExpired());
show('Inicializa una bóveda nueva o desbloquea la existente.');
