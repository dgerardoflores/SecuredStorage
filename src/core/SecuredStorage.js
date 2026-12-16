import {
  legacyHash, encryptLegacy, decryptLegacy, decodeLegacy
} from '../legacy/crypto.bundle.js';

const warned = new Set();
const MAX_INDEX_KEYS = 10000;
function deprecated(method) {
  if (!warned.has(method)) {
    warned.add(method);
    console.warn('SecuredStorage.' + method + ' está deprecado y usa cifrado heredado sin autenticación. Migra a createSecureVault.');
  }
}
function storage() {
  return globalThis.localStorage;
}
function requireKey(key) {
  if (key === undefined || key === null) throw new Error('It is mandatory to send a key');
  return String(key);
}
function password() {
  const pointer = storage().getItem('sapphire-pwd');
  const key = pointer && storage().getItem(pointer);
  if (!key) throw new Error('Inicializa SecuredStorage antes de usar la API heredada.');
  return key;
}
function initializeLegacy() {
  if (!storage().getItem('sapphire-pwd')) {
    throw new Error('La API heredada es de solo lectura. Usa createSecureVault para datos nuevos.');
  }
}
function legacyStorageKey(key, secret) {
  // 1.x used a fresh random IV for this lookup. In normal 1.x stores
  // it never matched the initialization entry and records were unprefixed.
  const lookup = encryptLegacy(window.navigator.userAgent, secret);
  const prefix = storage().getItem(lookup);
  const hash = legacyHash(key, secret);
  return prefix === null ? hash : prefix + '-' + hash;
}
function decodeValue(raw, key) {
  return JSON.parse(decryptLegacy(decodeLegacy(raw), key));
}
export default class SecuredStorage {
  /** @deprecated Use createSecureStorage. The original spelling is preserved. */
  static initalize(data) {
    deprecated('initalize');
    return initializeLegacy(data);
  }
  /** @deprecated Alias of initalize. Use createSecureStorage. */
  static initialize(data) {
    deprecated('initialize');
    return initializeLegacy(data);
  }
  /** @deprecated Legacy writes are disabled. */
  static set() {
    deprecated('set');
    throw new Error('La escritura heredada está deshabilitada. Migra a createSecureVault.');
  }
  /** @deprecated Use the asynchronous store.get method. */
  static get(key) {
    deprecated('get');
    key = requireKey(key);
    const secret = password();
    const raw = storage().getItem(legacyStorageKey(key, secret));
    return raw === null ? null : decodeValue(raw, secret);
  }
  /** @deprecated Delete only an explicitly supplied original key. */
  static delete(key) {
    deprecated('delete');
    const secret = password();
    const name = legacyStorageKey(requireKey(key), secret);
    if (!/^[a-f0-9]{32}$/.test(name)) throw new Error('Nombre heredado no reconocido.');
    storage().removeItem(name);
    return true;
  }
  /** @deprecated Supply original keys explicitly. The legacy index is untrusted. */
  static clear(keys) {
    deprecated('clear');
    if (!Array.isArray(keys) || keys.length > MAX_INDEX_KEYS) {
      throw new Error('Indica las claves originales para borrar datos heredados.');
    }
    const secret = password();
    const names = keys.map(key => legacyStorageKey(requireKey(key), secret));
    if (!names.every(name => /^[a-f0-9]{32}$/.test(name))) throw new Error('Nombre heredado no reconocido.');
    for (const name of new Set(names)) storage().removeItem(name);
    return true;
  }
}
