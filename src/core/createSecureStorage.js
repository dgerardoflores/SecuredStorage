import { SecureStorageError } from './errors.js';
import { isJsonValue, MAX_JSON_BYTES, MAX_RECORD_CHARS } from './json.js';
import { withLocalLock } from './locks.js';

const ITERATIONS = 600000;
const VERSION = 2;
const ALGORITHM = 'A256GCM';
const KDF = 'PBKDF2-SHA256';

function wellFormed(text) {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) return false;
  }
  return true;
}

function error(code, message, cause) {
  return new SecureStorageError(code, message, cause === undefined ? undefined : { cause });
}

function component(value, label) {
  if (typeof value !== 'string' || value.length === 0) {
    throw error('INVALID_OPTIONS', label + ' debe ser una cadena no vacía.');
  }
  try {
    return encodeURIComponent(value);
  } catch (cause) {
    throw error('INVALID_OPTIONS', label + ' contiene caracteres inválidos.', cause);
  }
}

function toBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function fromBase64(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw error('INVALID_RECORD', 'El registro cifrado no es válido.');
  }
  try {
    const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
    if (toBase64(bytes) !== value) throw new Error('Base64 no canónico');
    return bytes;
  } catch (cause) {
    throw error('INVALID_RECORD', 'El registro cifrado no es válido.', cause);
  }
}

function readRecord(raw) {
  try {
    if (typeof raw !== 'string' || raw.length > MAX_RECORD_CHARS) throw new Error();
    const record = JSON.parse(raw);
    if (!record || record.v !== VERSION || record.alg !== ALGORITHM ||
        record.kdf !== KDF || record.iterations !== ITERATIONS) throw new Error();
    const salt = fromBase64(record.salt);
    const iv = fromBase64(record.iv);
    const ciphertext = fromBase64(record.ct);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) throw new Error();
    return { salt, iv, ciphertext };
  } catch (cause) {
    throw error('INVALID_RECORD', 'El registro cifrado no es válido.', cause);
  }
}

function storageCall(storage, method, ...args) {
  try {
    return storage[method](...args);
  } catch (cause) {
    const code = cause?.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'STORAGE_UNAVAILABLE';
    throw error(code, 'No se pudo acceder al almacenamiento.', cause);
  }
}

/**
 * Creates a password-protected storage namespace using native Web Crypto.
 * The password and derived keys are never persisted by this library.
 */
export async function createSecureStorage(options = {}) {
  if (!options || typeof options !== 'object') throw error('INVALID_OPTIONS', 'Se requieren opciones.');
  const { namespace, passphrase, driver = 'localStorage' } = options;
  const prefix = 'secured-storage:v2:' + component(namespace, 'namespace') + ':';
  if (typeof passphrase !== 'string' || passphrase.length < 12 || !wellFormed(passphrase)) {
    throw error('INVALID_OPTIONS', 'La contraseña debe tener al menos 12 caracteres Unicode válidos.');
  }
  if (driver !== 'localStorage' && driver !== 'sessionStorage') {
    throw error('INVALID_OPTIONS', 'El tipo de almacenamiento no es válido.');
  }
  if (options.requireWebLocks !== undefined && typeof options.requireWebLocks !== 'boolean') {
    throw error('INVALID_OPTIONS', 'requireWebLocks debe ser booleano.');
  }
  const locks = globalThis.navigator?.locks;
  const hasWebLocks = typeof locks?.request === 'function';
  if (options.requireWebLocks && !hasWebLocks) {
    throw error('LOCK_UNAVAILABLE', 'Web Locks no está disponible en este entorno.');
  }
  async function withWriteLock(operation) {
    try {
      return await (hasWebLocks ? locks.request(prefix, operation) : withLocalLock(prefix, operation));
    } catch (cause) {
      if (cause instanceof SecureStorageError) throw cause;
      throw error('LOCK_FAILED', 'No se pudo obtener el bloqueo de escritura.', cause);
    }
  }
  const crypto = options.crypto ?? globalThis.crypto;
  if (!crypto?.subtle || typeof crypto.getRandomValues !== 'function' ||
      typeof TextEncoder !== 'function' || typeof TextDecoder !== 'function' ||
      typeof btoa !== 'function' || typeof atob !== 'function') {
    throw error('CRYPTO_UNAVAILABLE', 'Web Crypto requiere un entorno compatible y seguro.');
  }
  let storage;
  try {
    storage = options.storage ?? globalThis[driver];
    if (!storage || !['getItem', 'setItem', 'removeItem', 'key'].every(name => typeof storage[name] === 'function') ||
        typeof storage.length !== 'number') throw new Error();
  } catch (cause) {
    throw error('STORAGE_UNAVAILABLE', 'El almacenamiento no está disponible.', cause);
  }
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const passwordBytes = encoder.encode(passphrase);
  let masterKey;
  try {
    masterKey = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveKey']);
  } catch (cause) {
    throw error('CRYPTO_UNAVAILABLE', 'No se pudo inicializar Web Crypto.', cause);
  } finally {
    passwordBytes.fill(0);
  }

  function storageKey(key) { return prefix + component(key, 'key'); }
  function aad(fullKey) { return encoder.encode(fullKey); }
  async function derive(salt) {
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      masterKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }
  async function decrypt(raw, fullKey) {
    const { salt, iv, ciphertext } = readRecord(raw);
    try {
      const key = await derive(salt);
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: aad(fullKey), tagLength: 128 }, key, ciphertext
      );
      const bytes = new Uint8Array(plain);
      try {
        if (bytes.length > MAX_JSON_BYTES) throw new Error();
        return JSON.parse(decoder.decode(bytes));
      } finally {
        bytes.fill(0);
      }
    } catch (cause) {
      throw error('DECRYPTION_FAILED', 'Contraseña incorrecta o registro alterado.', cause);
    }
  }
  function read(fullKey) { return storageCall(storage, 'getItem', fullKey); }
  function unchanged(fullKey, previous) {
    if (read(fullKey) !== previous) throw error('CONFLICT', 'El registro cambió durante la operación.');
  }
  function entriesInNamespace() {
    const entries = [];
    let length;
    try { length = storage.length; }
    catch (cause) { throw error('STORAGE_UNAVAILABLE', 'No se pudo acceder al almacenamiento.', cause); }
    for (let i = 0; i < length; i++) {
      const fullKey = storageCall(storage, 'key', i);
      if (typeof fullKey === 'string' && fullKey.startsWith(prefix)) {
        const raw = read(fullKey);
        if (raw !== null) entries.push([fullKey, raw]);
      }
    }
    return entries;
  }

  return Object.freeze({
    async get(key) {
      const fullKey = storageKey(key);
      const raw = read(fullKey);
      return raw === null ? null : decrypt(raw, fullKey);
    },
    async set(key, value) {
      const fullKey = storageKey(key);
      let plaintext;
      try {
        if (!isJsonValue(value)) throw new Error();
        const json = JSON.stringify(value);
        if (json === undefined) throw new Error();
        plaintext = encoder.encode(json);
        if (plaintext.length > MAX_JSON_BYTES) {
          plaintext.fill(0);
          throw new Error();
        }
      } catch (cause) {
        throw error('INVALID_VALUE', 'El valor debe ser JSON válido dentro de los límites permitidos.', cause);
      }
      return withWriteLock(async () => {
        const previous = read(fullKey);
        let witness;
        if (previous !== null) await decrypt(previous, fullKey);
        else {
          // Reject a different password before adding a key to an existing namespace.
          witness = entriesInNamespace()[0];
          if (witness) await decrypt(witness[1], witness[0]);
        }
        let record;
        try {
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const key = await derive(salt);
          const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv, additionalData: aad(fullKey), tagLength: 128 }, key, plaintext
          );
          record = JSON.stringify({
            v: VERSION, alg: ALGORITHM, kdf: KDF, iterations: ITERATIONS,
            salt: toBase64(salt), iv: toBase64(iv), ct: toBase64(new Uint8Array(ciphertext))
          });
        } catch (cause) {
          throw error('ENCRYPTION_FAILED', 'No se pudo cifrar el valor.', cause);
        }
        unchanged(fullKey, previous);
        if (previous === null) {
          if (witness) unchanged(witness[0], witness[1]);
          else {
            // Some browsers expose another tab's storage updates after an
            // asynchronous crypto operation. Authenticate the newly visible
            // record before proceeding with this write.
            const visible = entriesInNamespace()[0];
            if (visible) {
              await decrypt(visible[1], visible[0]);
              unchanged(visible[0], visible[1]);
              unchanged(fullKey, previous);
            }
          }
        }
        storageCall(storage, 'setItem', fullKey, record);
      }).finally(() => plaintext.fill(0));
    },
    delete(key) {
      return withWriteLock(async () => {
        const fullKey = storageKey(key);
        const previous = read(fullKey);
        if (previous === null) return false;
        await decrypt(previous, fullKey);
        unchanged(fullKey, previous);
        storageCall(storage, 'removeItem', fullKey);
        return true;
      });
    },
    clear() {
      return withWriteLock(async () => {
        const entries = entriesInNamespace();
        // Authenticate every entry before removing any of them.
        for (const [fullKey, raw] of entries) await decrypt(raw, fullKey);
        for (const [fullKey, raw] of entries) unchanged(fullKey, raw);
        for (const [fullKey, raw] of entries) {
          unchanged(fullKey, raw);
          storageCall(storage, 'removeItem', fullKey);
        }
      });
    }
  });
}
