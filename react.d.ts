import type { JsonValue, SecureVault } from './vault.js';
export interface VaultValueState {
  value: JsonValue | null;
  loading: boolean;
  error: unknown;
}
export declare function useVaultValue(vault: SecureVault, key: string): VaultValueState;
