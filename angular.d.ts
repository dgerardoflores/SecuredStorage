import type { DestroyRef, Signal } from '@angular/core';
import type { JsonValue, SecureVault } from './vault.js';
export declare function createVaultSignal(vault: SecureVault, key: string, destroyRef?: DestroyRef): {
  value: Signal<JsonValue | null>;
  loading: Signal<boolean>;
  error: Signal<unknown>;
  refresh(): Promise<void>;
  dispose(): void;
};
/** Call in an injection context. The observer is disposed with its owner. */
export declare function injectVaultSignal(vault: SecureVault, key: string): ReturnType<typeof createVaultSignal>;
