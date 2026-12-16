import { DestroyRef, inject, signal } from '@angular/core';
import { observeVault } from './src/vault/observe.js';

export function createVaultSignal(vault, key, destroyRef) {
  const value = signal(null), loading = signal(true), error = signal(null);
  const observer = observeVault(vault, key, state => {
    value.set(state.value);
    loading.set(state.loading);
    error.set(state.error);
  });
  const unregister = destroyRef?.onDestroy(observer.dispose);
  return {
    value: value.asReadonly(), loading: loading.asReadonly(), error: error.asReadonly(),
    refresh: observer.refresh,
    dispose() { unregister?.(); observer.dispose(); }
  };
}

// Call in an Angular injection context to dispose with its owner.
export function injectVaultSignal(vault, key) {
  return createVaultSignal(vault, key, inject(DestroyRef));
}
