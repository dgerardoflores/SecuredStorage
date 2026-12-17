import type { StorageAdapter } from './index.js';
/** Synchronous Web Storage interface supported by Storagera. */
export interface StorageraLike {
  readonly length: number;
  key(index: number): string | null | undefined;
  getItem(key: string): unknown;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
/** Adapts synchronous Web Storage without adding persistence or cross-tab events. */
export declare function createStorageraAdapter(storage: StorageraLike): StorageAdapter;
