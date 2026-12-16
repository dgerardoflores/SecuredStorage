export const MAX_JSON_BYTES = 5 * 1024 * 1024;
export const MAX_RECORD_CHARS = 8 * 1024 * 1024;
const MAX_DEPTH = 64;
const MAX_NODES = 100000;

// Reject values JSON would discard, and bound work before serialization.
export function isJsonValue(value) {
  const ancestors = new WeakSet();
  let nodes = 0;
  let stringUnits = 0;
  function visit(value, depth) {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) return false;
    if (typeof value === 'string') {
      stringUnits += value.length;
      return stringUnits <= MAX_JSON_BYTES;
    }
    if (value === null || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0);
    if (typeof value !== 'object' || ancestors.has(value)) return false;
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return false;
    if (Object.getOwnPropertySymbols(value).length) return false;
    const names = Object.getOwnPropertyNames(value);
    if (names.length > MAX_NODES || (array && names.length !== value.length + 1)) return false;
    ancestors.add(value);
    try {
      for (const key of names) {
        if (array && key === 'length') continue;
        if (!array && (stringUnits += key.length) > MAX_JSON_BYTES) return false;
        if (array && (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) return false;
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !descriptor.enumerable || !('value' in descriptor) ||
            !visit(descriptor.value, depth + 1)) return false;
      }
      return true;
    } finally {
      ancestors.delete(value);
    }
  }
  return visit(value, 0);
}
