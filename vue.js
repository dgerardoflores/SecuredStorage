import { shallowRef, getCurrentScope, onScopeDispose, toValue, watch } from 'vue';
import { observeVault } from './src/vault/observe.js';

export function useVaultValue(vault, key) {
  const value = shallowRef(null), loading = shallowRef(true), error = shallowRef(null);
  let observer, disposed = false;
  const stop = watch(() => toValue(key), currentKey => {
    observer?.dispose();
    observer = observeVault(vault, currentKey, state => {
      value.value = state.value;
      loading.value = state.loading;
      error.value = state.error;
    });
  }, { immediate: true, flush: 'sync' });
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    observer?.dispose();
    value.value = null;
    loading.value = false;
    error.value = null;
  }
  if (getCurrentScope()) onScopeDispose(dispose);
  return { value, loading, error, refresh: () => observer?.refresh() ?? Promise.resolve(), dispose };
}
