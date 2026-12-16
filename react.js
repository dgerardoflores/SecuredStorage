import { useEffect, useState } from 'react';
import { observeVault } from './src/vault/observe.js';

export function useVaultValue(vault, key) {
  const empty = { value: null, loading: true, error: null };
  const [state, setState] = useState({ vault, key, result: empty });
  useEffect(() => {
    const observer = observeVault(vault, key, result => setState({ vault, key, result }));
    return () => observer.dispose();
  }, [vault, key]);
  return state.vault === vault && state.key === key ? state.result : empty;
}
