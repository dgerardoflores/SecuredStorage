// Compatibility only. AES-CTR and MD5 are retained for the 1.x wire format.
import { ctr } from '@noble/ciphers/aes.js';
import md5 from 'blueimp-md5';

function base64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function bytes(base64Text) {
  return Uint8Array.from(atob(base64Text), char => char.charCodeAt(0));
}
export function randomBytes(length) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}
export function legacyHash(value, key) {
  return key === undefined ? md5(value) : md5(value, key);
}
export function encryptLegacy(value, key) {
  const encoder = new TextEncoder();
  const iv = randomBytes(16);
  const keyBytes = encoder.encode(key);
  if (keyBytes.length !== 16) throw new Error('La clave heredada debe ocupar 16 bytes.');
  const ciphertext = ctr(keyBytes, iv).encrypt(encoder.encode(value));
  const result = new Uint8Array(iv.length + ciphertext.length);
  result.set(iv);
  result.set(ciphertext, iv.length);
  return base64(result);
}
export function decryptLegacy(value, key) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const data = bytes(value);
  if (data.length < 16) throw new Error('Registro heredado inválido.');
  const keyBytes = encoder.encode(key);
  if (keyBytes.length !== 16) throw new Error('Clave heredada inválida.');
  return decoder.decode(ctr(keyBytes, data.subarray(0, 16)).decrypt(data.subarray(16)));
}
export function encodeLegacy(value) { return btoa(value); }
export function decodeLegacy(value) { return atob(value); }
