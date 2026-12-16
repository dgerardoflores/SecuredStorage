import type { SecureVault } from './vault.js';
export { VaultError } from './vault.js';
export type WorkerVault = Omit<SecureVault, 'lock' | 'dispose' | 'migrateFrom' | 'migrateTo'> & {
  lock(): Promise<void>;
  dispose(): Promise<void>;
  terminate(): void;
};
export declare function createWorkerVault(worker: Worker, namespace: string): Promise<WorkerVault>;
