import type { StorageAdapter } from './index.js';
import type { DomStorageLike } from './dom-storage.js';
export type StorageraLike = DomStorageLike;
/** Adapts synchronous Web Storage without adding persistence or cross-tab events. */
export declare function createStorageraAdapter(storage: StorageraLike): StorageAdapter;
