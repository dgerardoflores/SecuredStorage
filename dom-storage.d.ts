import type { StorageAdapter } from './index.js';
import type { StorageraLike } from './storagera.js';
/** @deprecated Use StorageraLike from secured-storage/storagera. */
export type DomStorageLike = StorageraLike;
/** @deprecated Use createStorageraAdapter from secured-storage/storagera. */
export declare function createDomStorageAdapter(storage: DomStorageLike): StorageAdapter;
