import { fail } from './errors.js';
import { MAX_JSON_BYTES, MAX_RECORD_CHARS } from '../core/json.js';

export const ITERATIONS = 600000;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
export const utf8 = value => encoder.encode(value);
export function random(crypto, length) { return crypto.getRandomValues(new Uint8Array(length)); }
export function b64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}
export function un64(value, length) {
  if (typeof value !== 'string' || value.length > MAX_RECORD_CHARS || value.length % 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw fail('INVALID_RECORD', 'Base64 inválido.');
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
  if ((length !== undefined && bytes.length !== length) || b64(bytes) !== value) {
    throw fail('INVALID_RECORD', 'Longitud o codificación inválida.');
  }
  return bytes;
}
export function parse(raw) {
  try {
    if (typeof raw !== 'string' || raw.length > MAX_RECORD_CHARS) throw new Error();
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') throw new Error();
    return obj;
  } catch (cause) { throw fail('INVALID_RECORD', 'Registro de bóveda inválido.', cause); }
}
export async function derive(crypto, passphrase, salt) {
  if (typeof passphrase !== 'string' || passphrase.length < 12 || passphrase.length > 4096) {
    throw fail('INVALID_OPTIONS', 'La contraseña debe tener entre 12 y 4096 caracteres.');
  }
  // Reject unpaired surrogates, which TextEncoder would otherwise replace.
  try { encodeURIComponent(passphrase); } catch (cause) { throw fail('INVALID_OPTIONS', 'Contraseña Unicode inválida.', cause); }
  const bytes = utf8(passphrase);
  try {
    const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  } finally { bytes.fill(0); }
}
export function importDataKey(crypto, bytes) {
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(crypto, key, bytes, aad) {
  const iv = random(crypto, 12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(aad), tagLength: 128 }, key, bytes
  );
  return { iv: b64(iv), ct: b64(new Uint8Array(ciphertext)) };
}
export async function unseal(crypto, key, record, aad) {
  const iv = un64(record.iv, 12);
  const ct = un64(record.ct);
  if (ct.length < 16 || ct.length > MAX_JSON_BYTES + 16) throw fail('INVALID_RECORD', 'Cifrado inválido.');
  try {
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: utf8(aad), tagLength: 128 }, key, ct
    ));
  } catch (cause) { throw fail('DECRYPTION_FAILED', 'Contraseña incorrecta o datos alterados.', cause); }
}
export function decodeJson(bytes) {
  try { return JSON.parse(decoder.decode(bytes)); }
  catch (cause) { throw fail('INVALID_RECORD', 'JSON descifrado inválido.', cause); }
}
