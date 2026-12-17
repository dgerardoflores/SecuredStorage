import type { StorageAdapter } from './index.js';
/** Synchronous Web Storage shape, including legacy dom-storage key() results. */
export interface DomStorageLike {
  readonly length: number;
  key(index: number): string | null | undefined;
  getItem(key: string): unknown;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
/** Does not add persistence, encryption, or cross-context synchronization. */
export declare function createDomStorageAdapter(storage: DomStorageLike): StorageAdapter;
