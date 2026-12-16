// Domain-separated keys for the private v4 index.
export async function importPrivateKeys(crypto, raw) {
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const params = label => ({
    name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32),
    info: new TextEncoder().encode('secured-storage:v4:' + label)
  });
  const nameKey = await crypto.subtle.deriveKey(params('names'), base,
    { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  const headerKey = await crypto.subtle.deriveKey(params('headers'), base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { nameKey, headerKey };
}
