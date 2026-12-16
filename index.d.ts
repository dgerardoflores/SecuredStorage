export type StorageDriver = 'localStorage' | 'sessionStorage';
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type SecureStorageErrorCode =
  | 'INVALID_OPTIONS' | 'INVALID_VALUE' | 'CRYPTO_UNAVAILABLE' | 'INVALID_RECORD'
  | 'DECRYPTION_FAILED' | 'ENCRYPTION_FAILED' | 'STORAGE_UNAVAILABLE'
  | 'QUOTA_EXCEEDED' | 'CONFLICT' | 'LOCK_UNAVAILABLE' | 'LOCK_FAILED';
export declare const TypesStorages: Readonly<{
  LOCAL_STORAGE: 'localStorage';
  SESSION_STORAGE: 'sessionStorage';
}>;
export declare class SecureStorageError extends Error {
  constructor(code: SecureStorageErrorCode, message: string, options?: { cause?: unknown });
  readonly code: SecureStorageErrorCode;
}
export interface StorageAdapter {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export interface SecureStorageOptions {
  namespace: string;
  passphrase: string;
  driver?: StorageDriver;
  storage?: StorageAdapter;
  crypto?: Crypto;
  requireWebLocks?: boolean;
}
export interface SecureStorage {
  get(key: string): Promise<JsonValue | null>;
  set(key: string, value: JsonValue): Promise<void>;
  delete(key: string): Promise<boolean>;
  clear(): Promise<void>;
}
export declare function createSecureStorage(options: SecureStorageOptions): Promise<SecureStorage>;
export interface LegacyStorageOptions {
  key?: string;
  prefix?: string | null;
  enableExtraSecure?: boolean;
}
/** @deprecated Read-only legacy migration API. New writes are disabled. */
export declare class SecuredStorage {
  /** @deprecated Use createSecureStorage. */
  static initalize(options?: LegacyStorageOptions | null): void;
  /** @deprecated Use createSecureStorage. */
  static initialize(options?: LegacyStorageOptions | null): void;
  /** @deprecated Always throws. Use createSecureVault for new writes. */
  static set(key: string, value: Exclude<JsonValue, null>): never;
  /** @deprecated Use the asynchronous store.get method. */
  static get(key: string): JsonValue | null;
  /** @deprecated Use the asynchronous store.delete method. */
  static delete(key: string): boolean;
  /** @deprecated Use the asynchronous store.clear method. */
  static clear(keys: string[]): boolean;
}
