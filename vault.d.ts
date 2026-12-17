import type { JsonValue, StorageAdapter } from './index.js';
export type { JsonValue } from './index.js';

export type VaultErrorCode =
  | 'INVALID_OPTIONS' | 'INVALID_VALUE' | 'INVALID_RECORD' | 'CRYPTO_UNAVAILABLE'
  | 'STORAGE_UNAVAILABLE' | 'QUOTA_EXCEEDED' | 'LOCK_UNAVAILABLE' | 'LOCKED'
  | 'DISPOSED' | 'NOT_INITIALIZED' | 'ALREADY_INITIALIZED' | 'UNLOCK_FAILED'
  | 'DECRYPTION_FAILED' | 'VAULT_STALE' | 'CONFLICT' | 'WORKER_ERROR' | 'VAULT_MISSING' | 'CHECKPOINT_MISMATCH'
  | 'SCHEMA_VALIDATION_FAILED';
export declare class VaultError extends Error {
  constructor(code: VaultErrorCode, message: string, options?: { cause?: unknown });
  readonly code: VaultErrorCode;
}
export interface VaultOptions {
  namespace: string;
  driver?: 'localStorage' | 'sessionStorage' | 'indexedDB' | 'custom';
  storage?: StorageAdapter;
  indexedDB?: IDBFactory;
  crypto?: Crypto;
  locks?: Pick<LockManager, 'request'>;
  /** Defaults to true. Without Web Locks, cross-tab coordination is unavailable. */
  requireWebLocks?: boolean;
}
/** Structural Standard Schema v1 interface, compatible with Zod and Valibot. */
export interface VaultSchema {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) =>
      | { readonly value: unknown; readonly issues?: undefined }
      | { readonly issues: ReadonlyArray<{ readonly message: string }> }
      | Promise<
        | { readonly value: unknown; readonly issues?: undefined }
        | { readonly issues: ReadonlyArray<{ readonly message: string }> }
      >;
  };
}
export interface WriteOptions { ttlMs?: number; schema?: VaultSchema }
export interface VaultPage { entries: [string, JsonValue][]; nextCursor: string | null }
export interface PageOptions { limit?: number; cursor?: string | null }
export interface ImportOptions { overwrite?: boolean }
export type VaultEvent =
  | { type: 'set' | 'delete'; key: string }
  | { type: 'clear' | 'lock' | 'unlock' }
  | { type: 'rotate'; revision: string };
export interface MigrationSource {
  get(key: string): JsonValue | null | Promise<JsonValue | null>;
  has?(key: string): boolean | Promise<boolean>;
}
export interface MigrationResult {
  migrated: string[];
  skipped: string[];
  failed: { key: string; code: string }[];
}
export interface SecureVault {
  initialize(passphrase: string): Promise<void>;
  unlock(passphrase: string, options?: { checkpoint?: string }): Promise<void>;
  lock(): void;
  isLocked(): boolean;
  rotatePassphrase(passphrase: string): Promise<void>;
  createCheckpoint(): Promise<string>;
  verifyCheckpoint(expected: string): Promise<boolean>;
  get(key: string): Promise<JsonValue | null>;
  has(key: string): Promise<boolean>;
  set(key: string, value: JsonValue, options?: WriteOptions): Promise<void>;
  /** Synchronous read-modify-write under a cross-context Web Lock. Preserves TTL by default. */
  update(key: string, updater: (value: JsonValue | null, exists: boolean) => JsonValue, options?: Pick<WriteOptions, 'ttlMs'>): Promise<JsonValue>;
  /** Pages are ordered by storage key and may contain fewer entries due to expiration or byte limits. */
  list(options?: PageOptions): Promise<VaultPage>;
  delete(key: string): Promise<boolean>;
  clear(): Promise<void>;
  pruneExpired(): Promise<number>;
  keys(): Promise<string[]>;
  setMany(entries: ReadonlyArray<readonly [string, JsonValue]>, options?: WriteOptions): Promise<void>;
  getMany(keys: readonly string[]): Promise<(JsonValue | null)[]>;
  subscribe(listener: (event: VaultEvent) => void): () => void;
  migrateFrom(source: MigrationSource, keys: readonly string[], options?: ImportOptions): Promise<MigrationResult>;
  migrateTo(target: SecureVault, backupPassphrase: string, options?: ImportOptions): Promise<{
    verified: string[]; unverified: string[]; skipped: string[];
  }>;
  exportEncrypted(passphrase: string): Promise<string>;
  importEncrypted(backup: string, passphrase: string, options?: ImportOptions): Promise<{ imported: string[]; skipped: string[] }>;
  dispose(): void;
}
export declare function createSecureVault(options: VaultOptions): Promise<SecureVault>;
