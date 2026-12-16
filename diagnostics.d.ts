export interface StorageDiagnostics {
  capabilities: {
    secureContext: boolean | null;
    webCrypto: boolean;
    indexedDB: boolean;
    webLocks: boolean;
    workers: boolean;
    estimate: boolean;
    persist: boolean;
  };
  estimate: { usage: number | null; quota: number | null } | null;
  persisted: boolean | null;
  issues: string[];
}
export declare function getStorageDiagnostics(): Promise<StorageDiagnostics>;
export declare function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unavailable' | 'error'>;
