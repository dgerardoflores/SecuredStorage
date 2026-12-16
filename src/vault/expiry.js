// Separate authentication key for visible expiration metadata.
export async function importExpiryKey(crypto, raw) {
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32),
    info: new TextEncoder().encode('secured-storage:v3:expiry-key')
  }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']);
}
