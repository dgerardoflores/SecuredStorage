import type { DestroyRef, Signal } from '@angular/core';
import type { JsonValue, SecureVault } from './vault.js';
export declare function createVaultSignal(vault: SecureVault, key: string, destroyRef?: DestroyRef): {
  value: Signal<JsonValue | null>;
  loading: Signal<boolean>;
  error: Signal<unknown>;
  refresh(): Promise<void>;
  dispose(): void;
};
