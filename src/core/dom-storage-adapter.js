/**
 * Adapt a synchronous Web Storage implementation, including dom-storage instances.
 * Encryption is performed by secured-storage, before values reach this adapter.
 */
export function createDomStorageAdapter(storage) {
  if (!storage || !['getItem', 'setItem', 'removeItem', 'key'].every(
    name => typeof storage[name] === 'function'
  )) throw new TypeError('Se requiere un almacenamiento Web Storage síncrono.');

  function length() {
    const size = storage.length;
    if (!Number.isSafeInteger(size) || size < 0) throw new TypeError('Longitud de almacenamiento inválida.');
    return size;
  }
  function checkKey(key) {
    if (typeof key !== 'string') throw new TypeError('La clave debe ser una cadena.');
  }
  function requireSync(result) {
    if (result && typeof result.then === 'function') {
      Promise.resolve(result).catch(() => {});
      throw new TypeError('El almacenamiento debe ser síncrono.');
    }
    return result;
  }
  length();
  return Object.freeze({
    get length() { return length(); },
    key(index) {
      const key = requireSync(storage.key(index));
      if (key == null) return null;
      checkKey(key);
      return key;
    },
    getItem(key) {
      checkKey(key);
      const value = requireSync(storage.getItem(key));
      if (value === null || typeof value === 'string') return value;
      throw new TypeError('El almacenamiento debe devolver cadenas o null.');
    },
    setItem(key, value) {
      checkKey(key);
      if (typeof value !== 'string') throw new TypeError('El valor debe ser una cadena.');
      requireSync(storage.setItem(key, value));
    },
    removeItem(key) {
      checkKey(key);
      requireSync(storage.removeItem(key));
    }
  });
}
