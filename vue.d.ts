import type { MaybeRefOrGetter, ShallowRef } from 'vue';
import type { JsonValue, SecureVault } from './vault.js';
export declare function useVaultValue(vault: SecureVault, key: MaybeRefOrGetter<string>): {
  value: ShallowRef<JsonValue | null>;
  loading: ShallowRef<boolean>;
  error: ShallowRef<unknown>;
  refresh(): Promise<void>;
  dispose(): void;
};
