import type { JsonValue, SecureVault } from './vault.js';

export interface VaultValueState {
  value: JsonValue | null;
  loading: boolean;
  error: unknown;
}

/** Observe a key in plain JavaScript or a custom integration. */
export declare function observeVault(
  vault: Pick<SecureVault, 'get' | 'subscribe'>,
  key: string,
  update: (state: VaultValueState) => void
): { refresh(): Promise<void>; dispose(): void };
