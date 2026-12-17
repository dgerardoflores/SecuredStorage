import { createSecureVault } from 'secured-storage/vault';

// The caller mounts a framework-specific view and returns its cleanup function.
export async function startDemo(name, mountView) {
  const status = document.querySelector('#status');
  const form = document.querySelector('#session');
  const input = document.querySelector('#passphrase');
  const vault = await createSecureVault({ namespace: 'example-' + name, driver: 'indexedDB' });
  const unmount = mountView(vault, document.querySelector('#view'));
  function report(error) { status.textContent = error?.code ?? 'No se pudo completar la operación'; }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const action = event.submitter?.value;
    if (action !== 'initialize' && action !== 'unlock') return;
    try {
      await vault[action](input.value);
      status.textContent = 'Bóveda desbloqueada';
    } catch (error) { report(error); }
    finally { input.value = ''; }
  });
  document.querySelector('#lock').addEventListener('click', () => {
    vault.lock(); status.textContent = 'Bóveda bloqueada';
  });
  document.querySelector('#theme').addEventListener('click', async () => {
    try {
      await vault.update('theme', value => value === 'dark' ? 'light' : 'dark');
      status.textContent = 'Tema guardado';
    } catch (error) { report(error); }
  });
  window.addEventListener('pagehide', () => { unmount(); vault.dispose(); }, { once: true });
}
