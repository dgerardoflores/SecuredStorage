import {
  createSecureStorage, SecureStorageError, type JsonValue, type StorageAdapter,
  type SecureStorageErrorCode, SecuredStorage
} from '../index.js';
import { createSecureStorage as modernFactory, type SecureStorageOptions } from 'secured-storage/modern';
import { SecuredStorage as LegacyStorage } from 'secured-storage/legacy';
import { createSecureVault, VaultError, type SecureVault } from 'secured-storage/vault';
import { useVaultValue as useReactVault } from 'secured-storage/react';
import { useVaultValue as useVueVault } from 'secured-storage/vue';
import { createVaultSignal, injectVaultSignal } from 'secured-storage/angular';
import { ref } from 'vue';
import { observeVault } from 'secured-storage/observe';

declare const adapter: StorageAdapter;
async function example() {
  const storage = await createSecureStorage({
    namespace: 'app', passphrase: 'una frase de prueba larga', storage: adapter,
    requireWebLocks: true
  });
  const value: JsonValue = await storage.get('key');
  await storage.set('key', { value });
  // @ts-expect-error Functions cannot be stored as JSON.
  await storage.set('bad', () => 1);
  const error = new SecureStorageError('INVALID_VALUE', 'invalid');
  const code: SecureStorageErrorCode = error.code;
  return code;
}
void example;
// Legacy declarations remain callable and carry @deprecated annotations.
SecuredStorage.initalize();
SecuredStorage.set('key', 'value');
const legacyValue: JsonValue = SecuredStorage.get('key');
void legacyValue;
void modernFactory;
void LegacyStorage;
type ModernOptions = SecureStorageOptions;
declare const modernOptions: ModernOptions;
void modernOptions;
declare const vault: SecureVault;
void createSecureVault({ namespace: 'app', driver: 'indexedDB' });
void vault.set('key', null, { ttlMs: 1000 });
void vault.setMany([['a', 1], ['b', null]]);
void vault.update('counter', (value, exists) => exists ? Number(value) + 1 : 1);
void vault.list({ limit: 20, cursor: null });
void vault.set('name', 'Ana', { schema: { '~standard': {
  version: 1, vendor: 'example', validate: value => ({ value })
} } });
void vault.migrateFrom(LegacyStorage, ['a']);
void useReactVault;
void useVueVault(vault, 'key').value.value;
void createVaultSignal(vault, 'key').value();
void injectVaultSignal(vault, 'key').value();
void useVueVault(vault, ref('key'));
void useVueVault(vault, () => 'key');
const observation = observeVault(vault, 'key', state => { void state.value; });
void observation.refresh();
observation.dispose();
void new VaultError('LOCKED', 'locked');

import { getStorageDiagnostics, requestPersistentStorage } from 'secured-storage/diagnostics';
import { createWorkerVault, type WorkerVault } from 'secured-storage/worker';
import { installVaultWorker } from 'secured-storage/vault-worker';
declare const worker: Worker;
declare const workerVault: WorkerVault;
void getStorageDiagnostics();
void requestPersistentStorage();
void createWorkerVault(worker, 'app');
void workerVault.lock();
void vault.migrateTo(vault, 'frase de respaldo segura');
void installVaultWorker;

import { createDomStorageAdapter, type DomStorageLike } from 'secured-storage/dom-storage';
declare const domStorage: DomStorageLike;
const domAdapter: StorageAdapter = createDomStorageAdapter(domStorage);
void createSecureVault({ namespace: 'custom', driver: 'custom', storage: domAdapter });
void createSecureStorage({ namespace: 'custom', passphrase: 'una frase de prueba larga', storage: domAdapter });

import { createStorageraAdapter, type StorageraLike } from 'secured-storage/storagera';
declare const storagera: StorageraLike;
const storageraAdapter: StorageAdapter = createStorageraAdapter(storagera);
void createSecureVault({ namespace: 'storagera', driver: 'custom', storage: storageraAdapter });
