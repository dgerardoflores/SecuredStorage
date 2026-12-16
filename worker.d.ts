import type { SecureVault, JsonValue, WriteOptions } from './vault.js';
export { VaultError } from './vault.js';
export type WorkerVault = Omit<SecureVault, 'lock' | 'dispose' | 'migrateFrom' | 'migrateTo' | 'update' | 'set' | 'setMany'> & {
  set(key: string, value: JsonValue, options?: Pick<WriteOptions, 'ttlMs'>): Promise<void>;
  setMany(entries: ReadonlyArray<readonly [string, JsonValue]>, options?: Pick<WriteOptions, 'ttlMs'>): Promise<void>;
  lock(): Promise<void>;
  dispose(): Promise<void>;
  terminate(): void;
};
export declare function createWorkerVault(worker: Worker, namespace: string): Promise<WorkerVault>;
