import { shallowRef, getCurrentScope, onScopeDispose } from 'vue';
import { observeVault } from './src/vault/observe.js';

export function useVaultValue(vault, key) {
  const value = shallowRef(null), loading = shallowRef(true), error = shallowRef(null);
  const observer = observeVault(vault, key, state => {
    value.value = state.value;
    loading.value = state.loading;
    error.value = state.error;
  });
  if (getCurrentScope()) onScopeDispose(observer.dispose);
  return { value, loading, error, ...observer };
}
