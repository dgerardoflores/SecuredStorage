import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { useVaultValue } from 'secured-storage/react';
import { startDemo } from './shared.js';

function Theme({ vault }) {
  const { value, loading, error } = useVaultValue(vault, 'theme');
  return createElement('span', null, vault.isLocked() ? 'Bóveda bloqueada' : loading ? 'Cargando…' : error ? 'Bóveda bloqueada' : String(value ?? 'Sin tema'));
}

await startDemo('react', (vault, element) => {
  const root = createRoot(element);
  root.render(createElement(Theme, { vault }));
  return () => root.unmount();
});
