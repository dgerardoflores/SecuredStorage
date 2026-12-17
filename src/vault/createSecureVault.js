import { webStorageBackend, indexedDbBackend } from './backend.js';
import { journaledWebStorageBackend } from './web-storage-journal.js';
import { fail } from './errors.js';
import { importExpiryKey } from './expiry.js';
import { importPrivateKeys } from './private-keys.js';
import { validateValue } from './schema.js';
import {
  ITERATIONS, random, b64, un64, parse, derive, importDataKey, seal, unseal, utf8, decodeJson
} from './crypto.js';
import { isJsonValue, MAX_JSON_BYTES, MAX_RECORD_CHARS } from '../core/json.js';
import { withLocalLock } from '../core/locks.js';

const META_VERSION = 3;
const localListeners = new Map();
const customStorageIds = new WeakMap();
let nextCustomStorageId = 0;
let contextId;
function component(value) {
  if (typeof value !== 'string' || !value.length || value.length > 1024) {
    throw fail('INVALID_OPTIONS', 'El nombre debe tener entre 1 y 1024 caracteres.');
  }
  try { return encodeURIComponent(value); }
  catch (cause) { throw fail('INVALID_OPTIONS', 'Nombre Unicode inválido.', cause); }
}
function checkOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw fail('INVALID_OPTIONS', 'Opciones inválidas.');
  }
  return options;
}
function validValue(value) {
  try {
    if (!isJsonValue(value)) throw new Error();
    const bytes = utf8(JSON.stringify(value));
    if (bytes.length > MAX_JSON_BYTES) { bytes.fill(0); throw new Error(); }
    return bytes;
  } catch (cause) { throw fail('INVALID_VALUE', 'Valor JSON inválido o excesivo.', cause); }
}

/** Opens a locked vault. Initialize a new vault or unlock an existing one explicitly. */
export async function createSecureVault(options = {}) {
  if (!options || typeof options !== 'object') throw fail('INVALID_OPTIONS', 'Opciones inválidas.');
  const namespace = options.namespace;
  const prefix = 'secured-storage:v3:' + component(namespace) + ':';
  const metaKey = prefix + 'meta';
  const recordPrefix = prefix + 'r:';
  const driver = options.driver ?? 'localStorage';
  const crypto = options.crypto ?? globalThis.crypto;
  if (!crypto?.subtle || typeof crypto.getRandomValues !== 'function' ||
      typeof btoa !== 'function' || typeof atob !== 'function') {
    throw fail('CRYPTO_UNAVAILABLE', 'Web Crypto no está disponible.');
  }
  let locks;
  try { locks = options.locks ?? globalThis.navigator?.locks; }
  catch (cause) { throw fail('LOCK_UNAVAILABLE', 'Web Locks no está disponible.', cause); }
  const hasLocks = typeof locks?.request === 'function';
  if (options.requireWebLocks !== undefined && typeof options.requireWebLocks !== 'boolean') {
    throw fail('INVALID_OPTIONS', 'requireWebLocks debe ser booleano.');
  }
  if ((options.requireWebLocks ?? true) && !hasLocks) {
    throw fail('LOCK_UNAVAILABLE', 'Web Locks es necesario para coordinar la bóveda.');
  }
  let backend, webStorage, atomicStorageAvailable = true;
  if (driver === 'indexedDB') backend = await indexedDbBackend(options.indexedDB);
  else if (driver === 'localStorage' || driver === 'sessionStorage' || driver === 'custom') {
    let storage;
    try { storage = options.storage ?? (driver === 'custom' ? null : globalThis[driver]); }
    catch (cause) { throw fail('STORAGE_UNAVAILABLE', 'Almacenamiento no disponible.', cause); }
    if (driver === 'localStorage' && !options.storage && typeof window !== 'undefined') {
      try { backend = await journaledWebStorageBackend(storage, options.indexedDB); }
      catch { backend = webStorageBackend(storage); atomicStorageAvailable = false; }
    } else backend = webStorageBackend(storage);
    webStorage = storage;
  } else throw fail('INVALID_OPTIONS', 'Controlador desconocido.');

  let session = null, epoch = 0, disposed = false, channel, storageListener;
  contextId ??= b64(random(crypto, 16));
  const listeners = new Set();
  let busName = prefix + driver;
  if (driver === 'custom') {
    if (!customStorageIds.has(webStorage)) customStorageIds.set(webStorage, ++nextCustomStorageId);
    busName += ':' + customStorageIds.get(webStorage);
  }
  function emit(event) {
    for (const listener of listeners) {
      try { listener(Object.freeze({ ...event })); } catch { /* Isolate subscribers. */ }
    }
  }
  function receive(event) {
    if (!event || typeof event.type !== 'string') return;
    if (event.type === 'lock' || (event.type === 'rotate' && session?.rev !== event.revision)) {
      session = null;
      epoch++;
    }
    emit(event);
  }
  const localReceive = event => receive(event);
  if (!localListeners.has(busName)) localListeners.set(busName, new Set());
  localListeners.get(busName).add(localReceive);
  if (driver !== 'sessionStorage' && driver !== 'custom' && typeof self !== 'undefined' && typeof BroadcastChannel === 'function') {
    try {
      channel = new BroadcastChannel(busName);
      channel.onmessage = message => {
        if (message.data?.context !== contextId) receive(message.data?.event);
      };
    } catch { /* Local notifications remain available. */ }
  }
  if (!channel && driver === 'localStorage' && typeof window !== 'undefined' && !options.storage) {
    storageListener = event => {
      if (event.storageArea !== webStorage) return;
      if (event.key === null || event.key === metaKey) { receive({ type: 'lock' }); return; }
      if (event.key.startsWith(prefix + 'g:')) { receive({ type: 'clear' }); return; }
      if (event.key.startsWith(recordPrefix)) {
        try {
          const key = decodeURIComponent(event.key.slice(recordPrefix.length));
          receive({ type: event.newValue === null ? 'delete' : 'set', key });
        } catch { /* Ignore invalid names. */ }
      }
    };
    window.addEventListener('storage', storageListener);
  }
  function publish(event) {
    emit(event);
    for (const listener of localListeners.get(busName) ?? []) {
      if (listener !== localReceive) listener(event);
    }
    try { channel?.postMessage({ context: contextId, event }); } catch { /* Notification is best effort. */ }
  }
  function ensureOpen() {
    if (disposed) throw fail('DISPOSED', 'La bóveda se cerró.');
  }
  function ensureEpoch(ticket) {
    ensureOpen();
    if (epoch !== ticket) throw fail('LOCKED', 'La bóveda está bloqueada.');
  }
  function coordinate(operation) {
    ensureOpen();
    if (hasLocks) return locks.request(prefix + 'write', operation);
    return withLocalLock(busName, operation);
  }
  const generationPrefix = generation => prefix + 'g:' + generation + ':r:';
  const recordsFor = current => current.generation ? generationPrefix(current.generation) : recordPrefix;
  function url64(bytes) { return b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  async function nameFor(key, current) {
    const encoded = component(key);
    if (!current.generation) return recordPrefix + encoded;
    const tag = await crypto.subtle.sign('HMAC', current.nameKey, utf8(JSON.stringify([namespace, 'name', key])));
    return recordsFor(current) + url64(new Uint8Array(tag));
  }
  function keyAad(meta) {
    return meta.v === 4 ? aad('key-v4', JSON.stringify([meta.rev, meta.generation])) : aad('key', meta.rev);
  }
  const aad = (purpose, id) => JSON.stringify([META_VERSION, namespace, purpose, id]);
  async function metadata() {
    const raw = await backend.read(metaKey);
    if (raw === null) return null;
    if (typeof raw !== 'string' || raw.length > 2048) throw fail('INVALID_RECORD', 'Metadatos excesivos.');
    const meta = parse(raw);
    if (![META_VERSION, 4].includes(meta.v) ||
        (meta.v === 4 && (typeof meta.generation !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(meta.generation))) ||
        meta.kdf !== 'PBKDF2-SHA256' || meta.iterations !== ITERATIONS) {
      throw fail('INVALID_RECORD', 'Metadatos de bóveda inválidos.');
    }
    un64(meta.rev, 16);
    un64(meta.salt, 16);
    un64(meta.iv, 12);
    un64(meta.ct, 48);
    return meta;
  }
  async function wrap(rawKey, passphrase, generation) {
    const salt = random(crypto, 16);
    const rev = b64(random(crypto, 16));
    const kek = await derive(crypto, passphrase, salt);
    const meta = { v: 4, generation, kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, rev, salt: b64(salt) };
    return { meta: { ...meta, ...await seal(crypto, kek, rawKey, keyAad(meta)) } };
  }
  async function importSession(raw, meta) {
    const key = await importDataKey(crypto, raw);
    const extra = meta.v === 4 ? await importPrivateKeys(crypto, raw) : { expiryKey: await importExpiryKey(crypto, raw) };
    return { key, ...extra, generation: meta.v === 4 ? meta.generation : null,
      rev: meta.rev, metadata: JSON.stringify(meta) };
  }
  async function active(ticket = epoch) {
    ensureEpoch(ticket);
    const current = session;
    if (!current) throw fail('LOCKED', 'La bóveda está bloqueada.');
    let meta;
    try { meta = await metadata(); }
    catch (cause) {
      ensureEpoch(ticket);
      session = null;
      epoch++;
      emit({ type: 'lock' });
      throw cause;
    }
    ensureEpoch(ticket);
    if (!meta || JSON.stringify(meta) !== current.metadata) {
      session = null;
      epoch++;
      emit({ type: 'lock' });
      if (!meta) throw fail('VAULT_MISSING', 'La bóveda ya no está disponible. Revisa tus copias de seguridad.');
      throw fail('VAULT_STALE', 'La bóveda cambió. Desbloquéala de nuevo.');
    }
    return current;
  }
  function lock() {
    ensureOpen();
    session = null;
    epoch++;
    publish({ type: 'lock' });
  }
  async function unlock(passphrase, options = {}) {
    checkOptions(options);
    if (options.checkpoint !== undefined) checkCheckpoint(options.checkpoint);
    ensureOpen();
    if (session) lock();
    const ticket = ++epoch;
    session = null;
    const meta = await metadata();
    if (!meta) throw fail('NOT_INITIALIZED', 'Inicializa la bóveda primero.');
    const kek = await derive(crypto, passphrase, un64(meta.salt, 16));
    let raw;
    try {
      raw = await unseal(crypto, kek, meta, keyAad(meta));
    } catch (cause) { throw fail('UNLOCK_FAILED', 'Contraseña incorrecta o bóveda alterada.', cause); }
    try {
      if (raw.length !== 32) throw fail('INVALID_RECORD', 'Clave de bóveda inválida.');
      const nextSession = await importSession(raw, meta);
      const latest = await metadata();
      ensureEpoch(ticket);
      if (!latest || JSON.stringify(latest) !== JSON.stringify(meta)) throw fail('VAULT_STALE', 'La bóveda cambió.');
      if (options.checkpoint !== undefined) {
        if (!hasLocks) throw fail('LOCK_UNAVAILABLE', 'La verificación requiere Web Locks.');
        const actual = await coordinate(() => checkpointFor(nextSession, ticket));
        ensureEpoch(ticket);
        if (actual !== options.checkpoint) throw fail('CHECKPOINT_MISMATCH', 'La bóveda no coincide con el checkpoint.');
      }
      session = nextSession;
      publish({ type: 'unlock' });
    } finally { raw.fill(0); }
  }
  // Page by physical key so deletion and traversal do not depend on a full key list.
  async function* namesUnder(base) {
    let after = null;
    while (true) {
      const names = await backend.page(base, after, 200);
      if (!names.length) return;
      for (const name of names) yield name;
      after = names[names.length - 1];
    }
  }
  async function deletePrefix(base) {
    let batch = [];
    for await (const name of namesUnder(base)) {
      batch.push(name);
      if (batch.length === 200) {
        await backend.write([], batch);
        batch = [];
      }
    }
    if (batch.length) await backend.write([], batch);
  }
  async function initialize(passphrase) {
    ensureOpen();
    if (session) lock();
    const ticket = ++epoch;
    session = null;
    await coordinate(async () => {
      ensureEpoch(ticket);
      if (await metadata()) throw fail('ALREADY_INITIALIZED', 'La bóveda ya existe.');
      if ((await backend.page(recordPrefix, null, 1)).length || (await backend.page(prefix + 'g:', null, 1)).length) {
        throw fail('INVALID_RECORD', 'Faltan los metadatos de la bóveda.');
      }
      const raw = random(crypto, 32);
      try {
        const generation = url64(random(crypto, 16));
        const { meta } = await wrap(raw, passphrase, generation);
        const nextSession = await importSession(raw, meta);
        ensureEpoch(ticket);
        await backend.write([[metaKey, JSON.stringify(meta)]], []);
        ensureEpoch(ticket);
        session = nextSession;
        publish({ type: 'unlock' });
      } finally { raw.fill(0); }
    });
  }
  // Copy into a new generation, then atomically switch the authenticated manifest.
  async function rotatePassphrase(passphrase) {
    if (!hasLocks) throw fail('LOCK_UNAVAILABLE', 'La rotación requiere Web Locks.');
    const ticket = epoch;
    await coordinate(async () => {
      const current = await active(ticket);
      const oldBase = recordsFor(current);
      const raw = random(crypto, 32);
      let stagedBase = null, committed = false, total = 0;
      try {
        const generation = url64(random(crypto, 16));
        if ((await backend.page(generationPrefix(generation), null, 1)).length) throw fail('CONFLICT', 'Generación duplicada.');
        stagedBase = generationPrefix(generation);
        const { meta } = await wrap(raw, passphrase, generation);
        const next = await importSession(raw, meta);
        for await (const key of listKeys(current, ticket)) {
          const entry = await readEntry(key, current, ticket);
          if (!entry.found) continue;
          const bytes = validValue({ value: entry.value, expiresAt: entry.expiresAt });
          try {
            total += bytes.length;
            if (total > 64 * 1024 * 1024) throw fail('INVALID_VALUE', 'La rotación excede el límite de 64 MiB.');
            const put = await sealEntry(next, key, bytes, entry.expiresAt);
            ensureEpoch(ticket);
            await backend.write([put], []);
          } finally { bytes.fill(0); }
        }
        await active(ticket);
        await backend.write([[metaKey, JSON.stringify(meta)]], []);
        committed = true;
        if (epoch === ticket && session === current) { session = next; epoch++; }
        publish({ type: 'rotate', revision: meta.rev });
        // Cleanup is best effort after the manifest is committed.
        try { await deletePrefix(oldBase); } catch { /* Old ciphertext may remain. */ }
      } finally {
        raw.fill(0);
        if (!committed && stagedBase) {
          try { await deletePrefix(stagedBase); } catch { /* Inactive generation may remain. */ }
        }
      }
    });
  }
  async function sealEntry(current, key, bytes, expiresAt) {
    const name = await nameFor(key, current);
    if (current.generation) {
      const id = name.slice(recordsFor(current).length);
      const sealed = await seal(crypto, current.key, bytes, aad('record-id', id));
      const headerBytes = utf8(JSON.stringify({ key, expiresAt }));
      try {
        const header = await seal(crypto, current.headerKey, headerBytes,
          aad('header-v4', JSON.stringify([id, sealed.iv])));
        return [name, JSON.stringify({ v: 4, ...sealed, header })];
      } finally { headerBytes.fill(0); }
    }
    const sealed = await seal(crypto, current.key, bytes, aad('record', key));
    const header = { e: expiresAt ?? null };
    const tag = await crypto.subtle.sign('HMAC', current.expiryKey,
      utf8(JSON.stringify([namespace, 'expiry', key, sealed.iv, header.e])));
    header.tag = b64(new Uint8Array(tag));
    return [name, JSON.stringify({ v: META_VERSION, ...sealed, header })];
  }
  async function privateHeader(record, id, current, ticket) {
    if (record.v !== 4 || !/^[A-Za-z0-9_-]{43}$/.test(id)) throw fail('INVALID_RECORD', 'Registro privado inválido.');
    un64(record.iv, 12);
    if (typeof record.header?.ct !== 'string' || record.header.ct.length > 8192) {
      throw fail('INVALID_RECORD', 'Encabezado privado excesivo.');
    }
    const bytes = await unseal(crypto, current.headerKey, record.header ?? {},
      aad('header-v4', JSON.stringify([id, record.iv])));
    try {
      ensureEpoch(ticket);
      const header = decodeJson(bytes);
      component(header.key);
      if (!(header.expiresAt === null || Number.isSafeInteger(header.expiresAt)) ||
          await nameFor(header.key, current) !== recordsFor(current) + id) {
        throw fail('INVALID_RECORD', 'Encabezado privado inválido.');
      }
      return header;
    } finally { bytes.fill(0); }
  }
  async function readEntry(key, current, ticket) {
    const name = await nameFor(key, current);
    const raw = await backend.read(name);
    ensureEpoch(ticket);
    if (raw === null) return { found: false, value: null, expiresAt: null };
    const record = parse(raw);
    if (record.v !== (current.generation ? 4 : META_VERSION)) throw fail('INVALID_RECORD', 'Versión de registro inválida.');
    const recordAad = current.generation ? aad('record-id', name.slice(recordsFor(current).length)) : aad('record', key);
    const bytes = await unseal(crypto, current.key, record, recordAad);
    try {
      const payload = decodeJson(bytes);
      if (!payload || !Object.prototype.hasOwnProperty.call(payload, 'value') ||
          !(payload.expiresAt === null || Number.isSafeInteger(payload.expiresAt))) {
        throw fail('INVALID_RECORD', 'Contenido de registro inválido.');
      }
      ensureEpoch(ticket);
      if (payload.expiresAt !== null && payload.expiresAt <= Date.now()) return { found: false, value: null, expiresAt: payload.expiresAt };
      return { found: true, value: payload.value, expiresAt: payload.expiresAt };
    } finally { bytes.fill(0); }
  }
  // Authenticate the small expiry header without decrypting the value.
  // Older v3 records have no header and are read through the original path.
  async function expiryOf(key, current, ticket) {
    const name = await nameFor(key, current);
    const raw = await backend.read(name);
    ensureEpoch(ticket);
    if (raw === null) return { found: false, expiresAt: null };
    const record = parse(raw);
    if (current.generation) {
      const header = await privateHeader(record, name.slice(recordsFor(current).length), current, ticket);
      if (header.key !== key) throw fail('INVALID_RECORD', 'Nombre de registro inválido.');
      return { found: header.expiresAt === null || header.expiresAt > Date.now(), expiresAt: header.expiresAt };
    }
    if (record.v !== META_VERSION) throw fail('INVALID_RECORD', 'Versión de registro inválida.');
    if (record.header === undefined) return readEntry(key, current, ticket);
    const { e, tag } = record.header ?? {};
    if (!(e === null || Number.isSafeInteger(e))) throw fail('INVALID_RECORD', 'Expiración inválida.');
    const signature = un64(tag, 32);
    un64(record.iv, 12);
    const valid = await crypto.subtle.verify('HMAC', current.expiryKey, signature,
      utf8(JSON.stringify([namespace, 'expiry', key, record.iv, e])));
    ensureEpoch(ticket);
    if (!valid) throw fail('INVALID_RECORD', 'Metadatos de expiración alterados.');
    return { found: e === null || e > Date.now(), expiresAt: e };
  }
  function prepare(key, value, ttlMs) {
    component(key);
    if (ttlMs !== undefined && (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 ||
        !Number.isSafeInteger(Date.now() + ttlMs))) throw fail('INVALID_OPTIONS', 'ttlMs debe ser un entero positivo.');
    const expiresAt = ttlMs === undefined ? null : Date.now() + ttlMs;
    const bytes = validValue({ value, expiresAt });
    return { key, bytes, expiresAt };
  }
  async function writePrepared(entries, overwrite = true, ticket = epoch) {
    try {
      return await coordinate(async () => {
        const current = await active(ticket);
        const puts = [], written = [];
        for (const item of entries) {
          if (!overwrite && (await expiryOf(item.key, current, ticket)).found) continue;
          const put = await sealEntry(current, item.key, item.bytes, item.expiresAt);
          puts.push(put);
          written.push(item.key);
        }
        await active(ticket);
        let completed = 0;
        try {
          await backend.write(puts, [], () => { completed++; });
        } catch (cause) {
          // Web Storage can commit a prefix of the batch before a quota error.
          for (const key of written.slice(0, completed)) publish({ type: 'set', key });
          throw cause;
        }
        ensureEpoch(ticket);
        for (const key of written) publish({ type: 'set', key });
        return written;
      });
    } finally { for (const item of entries) item.bytes.fill(0); }
  }
  async function* listKeys(current, ticket) {
    const base = recordsFor(current);
    for await (const name of namesUnder(base)) {
      ensureEpoch(ticket);
      if (current.generation) {
        const raw = await backend.read(name);
        if (raw === null) continue;
        yield (await privateHeader(parse(raw), name.slice(base.length), current, ticket)).key;
      } else {
        let key;
        try { key = decodeURIComponent(name.slice(base.length)); }
        catch (cause) { throw fail('INVALID_RECORD', 'Nombre de registro inválido.', cause); }
        if (await nameFor(key, current) !== name) throw fail('INVALID_RECORD', 'Nombre de registro inválido.');
        yield key;
      }
    }
    ensureEpoch(ticket);
  }
  function checkCheckpoint(value) {
    if (typeof value !== 'string' || !/^v1:[A-Za-z0-9_-]{43}$/.test(value)) {
      throw fail('INVALID_OPTIONS', 'Checkpoint inválido.');
    }
  }
  // A checkpoint is useful only when its expected value is kept outside this origin.
  async function checkpointFor(current, ticket) {
    ensureEpoch(ticket);
    const meta = await metadata();
    if (!meta || JSON.stringify(meta) !== current.metadata) throw fail('VAULT_STALE', 'La bóveda cambió.');
    const hashes = [];
    let total = 0;
    for await (const name of namesUnder(recordsFor(current))) {
      if (hashes.length >= 10000) throw fail('INVALID_VALUE', 'Demasiados registros para verificar.');
      const raw = await backend.read(name);
      ensureEpoch(ticket);
      if (raw === null) throw fail('CONFLICT', 'El conjunto cambió durante la verificación.');
      if (typeof raw !== 'string' || raw.length > MAX_RECORD_CHARS) throw fail('INVALID_RECORD', 'Registro excesivo.');
      const bytes = utf8(raw);
      try {
        total += bytes.length;
        if (total > 64 * 1024 * 1024) throw fail('INVALID_VALUE', 'La verificación excede el límite.');
        hashes.push([name, url64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))]);
      } finally { bytes.fill(0); }
    }
    const bytes = utf8(JSON.stringify(['secured-storage:checkpoint:1', namespace, current.metadata, hashes]));
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      ensureEpoch(ticket);
      const latest = await metadata();
      if (!latest || JSON.stringify(latest) !== current.metadata) throw fail('VAULT_STALE', 'La bóveda cambió.');
      return 'v1:' + url64(new Uint8Array(digest));
    } finally { bytes.fill(0); }
  }
  async function snapshot(ticket) {
    return coordinate(async () => {
      const current = await active(ticket);
      const result = [];
      let total = 0;
      for await (const key of listKeys(current, ticket)) {
        const entry = await readEntry(key, current, ticket);
        if (entry.found) {
          const item = [key, entry.value, entry.expiresAt];
          const bytes = utf8(JSON.stringify(item));
          total += bytes.length;
          bytes.fill(0);
          if (total > MAX_JSON_BYTES || result.length >= 10000) throw fail('INVALID_VALUE', 'La copia excede el límite.');
          result.push(item);
        }
      }
      await active(ticket);
      return result;
    });
  }
  async function migrateFrom(source, keys, options = {}) {
    checkOptions(options);
    if (!source || typeof source.get !== 'function' || !Array.isArray(keys) || keys.length > 10000 ||
        (options.overwrite !== undefined && typeof options.overwrite !== 'boolean')) {
      throw fail('INVALID_OPTIONS', 'Origen u opciones de migración inválidos.');
    }
    const ticket = epoch;
    await active(ticket);
    const result = { migrated: [], skipped: [], failed: [] };
    for (const key of keys) {
      try {
        component(key);
        const value = await source.get(key);
        if (value === null && !(typeof source.has === 'function' && await source.has(key))) {
          result.skipped.push(key); continue;
        }
        const written = await writePrepared([prepare(key, value)], options.overwrite === true, ticket);
        if (!written.length) { result.skipped.push(key); continue; }
        const current = await active(ticket);
        const restored = await readEntry(key, current, ticket);
        if (!restored.found || JSON.stringify(restored.value) !== JSON.stringify(value)) {
          throw fail('CONFLICT', 'No se pudo verificar la copia.');
        }
        result.migrated.push(key);
      } catch (cause) {
        result.failed.push({ key, code: cause?.code ?? 'MIGRATION_FAILED' });
      }
    }
    return result;
  }
  async function exportEncrypted(passphrase) {
    const ticket = epoch;
    const entries = await snapshot(ticket);
    const bytes = validValue(entries);
    try {
      const salt = random(crypto, 16);
      const key = await derive(crypto, passphrase, salt);
      const sealed = await seal(crypto, key, bytes, 'secured-storage:backup:1');
      await active(ticket);
      return JSON.stringify({ format: 'secured-storage-backup', v: 1, kdf: 'PBKDF2-SHA256',
        iterations: ITERATIONS, salt: b64(salt), ...sealed });
    } finally { bytes.fill(0); }
  }
  async function importEncrypted(backup, passphrase, options = {}) {
    checkOptions(options);
    const ticket = epoch;
    await active(ticket);
    if (options.overwrite !== undefined && typeof options.overwrite !== 'boolean') throw fail('INVALID_OPTIONS', 'Opciones inválidas.');
    const envelope = parse(backup);
    if (envelope.format !== 'secured-storage-backup' || envelope.v !== 1 ||
        envelope.kdf !== 'PBKDF2-SHA256' || envelope.iterations !== ITERATIONS) {
      throw fail('INVALID_RECORD', 'Copia de seguridad inválida.');
    }
    const key = await derive(crypto, passphrase, un64(envelope.salt, 16));
    const bytes = await unseal(crypto, key, envelope, 'secured-storage:backup:1');
    let entries;
    try { entries = decodeJson(bytes); } finally { bytes.fill(0); }
    if (!Array.isArray(entries) || entries.length > 10000) throw fail('INVALID_RECORD', 'Copia inválida.');
    const prepared = [], seen = new Set();
    try {
      for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length !== 3 || seen.has(entry[0]) ||
            !(entry[2] === null || Number.isSafeInteger(entry[2]))) throw fail('INVALID_RECORD', 'Entrada inválida.');
        seen.add(entry[0]);
        if (entry[2] !== null && entry[2] <= Date.now()) continue;
        component(entry[0]);
        prepared.push({ key: entry[0], expiresAt: entry[2], bytes: validValue({ value: entry[1], expiresAt: entry[2] }) });
      }
      const imported = await writePrepared(prepared, options.overwrite === true, ticket);
      return { imported, skipped: entries.map(entry => entry[0]).filter(key => !imported.includes(key)) };
    } finally { for (const item of prepared) item.bytes.fill(0); }
  }
  const vault = {
    initialize, unlock, lock, rotatePassphrase, migrateFrom, exportEncrypted, importEncrypted,
    async createCheckpoint() {
      if (!hasLocks) throw fail('LOCK_UNAVAILABLE', 'La verificación requiere Web Locks.');
      const ticket = epoch;
      return coordinate(async () => checkpointFor(await active(ticket), ticket));
    },
    async verifyCheckpoint(expected) {
      checkCheckpoint(expected);
      return await vault.createCheckpoint() === expected;
    },
    async migrateTo(target, backupPassphrase, options = {}) {
      checkOptions(options);
      if (!target || typeof target.importEncrypted !== 'function' || typeof target.get !== 'function' || typeof target.has !== 'function' ||
          (options.overwrite !== undefined && typeof options.overwrite !== 'boolean')) {
        throw fail('INVALID_OPTIONS', 'Destino de migración inválido.');
      }
      const backup = await exportEncrypted(backupPassphrase);
      const result = await target.importEncrypted(backup, backupPassphrase, options);
      const verified = [], unverified = [];
      for (const key of result.imported) {
        try {
          const [source, destination, sourceHas, targetHas] = await Promise.all([
            vault.get(key), target.get(key), vault.has(key), target.has(key)
          ]);
          (sourceHas && targetHas && JSON.stringify(source) === JSON.stringify(destination)
            ? verified : unverified).push(key);
        } catch { unverified.push(key); }
      }
      return { verified, unverified, skipped: result.skipped };
    },
    isLocked() { ensureOpen(); return session === null; },
    async get(key) {
      const ticket = epoch, current = await active(ticket);
      const value = (await readEntry(key, current, ticket)).value;
      await active(ticket);
      return value;
    },
    async has(key) {
      const ticket = epoch, current = await active(ticket);
      const found = (await readEntry(key, current, ticket)).found;
      await active(ticket);
      return found;
    },
    async set(key, value, options = {}) {
      const ticket = epoch;
      checkOptions(options);
      if (options.schema !== undefined) value = await validateValue(value, options.schema);
      const item = prepare(key, value, options.ttlMs);
      await writePrepared([item], true, ticket);
    },
    async setMany(entries, options = {}) {
      checkOptions(options);
      const ticket = epoch;
      if (!Array.isArray(entries) || entries.length > 10000) throw fail('INVALID_OPTIONS', 'Lote inválido.');
      const prepared = [];
      const seen = new Set();
      let total = 0;
      try {
        for (const entry of entries) {
          if (!Array.isArray(entry) || entry.length !== 2 || seen.has(entry[0])) throw fail('INVALID_OPTIONS', 'Lote inválido o duplicado.');
          seen.add(entry[0]);
          const value = options.schema === undefined ? entry[1] : await validateValue(entry[1], options.schema);
          const item = prepare(entry[0], value, options.ttlMs);
          prepared.push(item);
          total += item.bytes.length;
          if (total > MAX_JSON_BYTES) throw fail('INVALID_VALUE', 'El lote excede el límite.');
        }
        await writePrepared(prepared, true, ticket);
      } finally { for (const item of prepared) item.bytes.fill(0); }
    },
    async update(key, updater, options = {}) {
      checkOptions(options);
      component(key);
      if (typeof updater !== 'function' || options.schema !== undefined) {
        throw fail('INVALID_OPTIONS', 'Se requiere una función síncrona y opciones TTL.');
      }
      if (!hasLocks || !atomicStorageAvailable) throw fail('LOCK_UNAVAILABLE', 'La actualización atómica requiere Web Locks e IndexedDB para localStorage.');
      const ticket = epoch;
      return coordinate(async () => {
        const current = await active(ticket);
        const entry = await readEntry(key, current, ticket);
        const value = updater(entry.value, entry.found);
        const item = options.ttlMs === undefined
          ? { key, expiresAt: entry.found ? entry.expiresAt : null,
            bytes: validValue({ value, expiresAt: entry.found ? entry.expiresAt : null }) }
          : prepare(key, value, options.ttlMs);
        try {
          const put = await sealEntry(current, key, item.bytes, item.expiresAt);
          await active(ticket);
          if (backend.remember) await backend.remember(...put);
          else await backend.write([put], []);
          ensureEpoch(ticket);
          publish({ type: 'set', key });
          return value;
        } finally { item.bytes.fill(0); }
      });
    },
    async list(options = {}) {
      checkOptions(options);
      const limit = options.limit ?? 50, cursor = options.cursor ?? null;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200 ||
          (cursor !== null && (typeof cursor !== 'string' || cursor.length > 12000))) {
        throw fail('INVALID_OPTIONS', 'Paginación inválida.');
      }
      const ticket = epoch, current = await active(ticket), base = recordsFor(current);
      let after = null;
      if (cursor !== null) {
        const match = /^v1\.([A-Za-z0-9+/=]+)\.(.+)$/.exec(cursor);
        if (!match) throw fail('INVALID_OPTIONS', 'Cursor inválido.');
        if (match[1] !== current.rev) throw fail('CONFLICT', 'El cursor pertenece a otra revisión.');
        const suffix = match[2];
        if (current.generation) {
          if (!/^[A-Za-z0-9_-]{43}$/.test(suffix)) throw fail('INVALID_OPTIONS', 'Cursor inválido.');
        } else {
          try { if (component(decodeURIComponent(suffix)) !== suffix) throw new Error(); }
          catch { throw fail('INVALID_OPTIONS', 'Cursor inválido.'); }
        }
        after = base + suffix;
      }
      const names = await backend.page(base, after, limit + 1);
      const entries = [];
      let last = null, total = 0, more = names.length > limit;
      for (const name of names.slice(0, limit)) {
        let key;
        if (current.generation) {
          const raw = await backend.read(name);
          if (raw !== null) key = (await privateHeader(parse(raw), name.slice(base.length), current, ticket)).key;
        } else {
          try { key = decodeURIComponent(name.slice(base.length)); }
          catch (cause) { throw fail('INVALID_RECORD', 'Nombre de registro inválido.', cause); }
          if (await nameFor(key, current) !== name) throw fail('INVALID_RECORD', 'Nombre de registro inválido.');
        }
        const entry = key === undefined ? null : await readEntry(key, current, ticket);
        if (entry?.found) {
          const bytes = utf8(JSON.stringify(entry.value));
          const size = bytes.length;
          bytes.fill(0);
          if (entries.length && total + size > MAX_JSON_BYTES) { more = true; break; }
          total += size;
          entries.push([key, entry.value]);
        }
        last = name;
      }
      await active(ticket);
      return { entries, nextCursor: more && last !== null ? 'v1.' + current.rev + '.' + last.slice(base.length) : null };
    },
    async getMany(keys) {
      if (!Array.isArray(keys) || keys.length > 10000) throw fail('INVALID_OPTIONS', 'Lista de claves inválida.');
      const ticket = epoch, current = await active(ticket);
      const values = [], cache = new Map();
      let total = 0;
      for (const key of keys) {
        const repeated = cache.has(key);
        if (!repeated) {
          const value = (await readEntry(key, current, ticket)).value;
          const bytes = utf8(JSON.stringify(value));
          total += bytes.length;
          bytes.fill(0);
          if (total > MAX_JSON_BYTES) throw fail('INVALID_VALUE', 'La lectura excede el límite.');
          cache.set(key, value);
        }
        // Count repeated values too, since callers may serialize the result.
        const value = cache.get(key);
        if (repeated) {
          const bytes = utf8(JSON.stringify(value));
          total += bytes.length;
          bytes.fill(0);
          if (total > MAX_JSON_BYTES) throw fail('INVALID_VALUE', 'La lectura excede el límite.');
        }
        values.push(repeated ? JSON.parse(JSON.stringify(value)) : value);
      }
      await active(ticket);
      return values;
    },
    async keys() {
      const ticket = epoch, current = await active(ticket);
      const live = [];
      for await (const key of listKeys(current, ticket)) if ((await expiryOf(key, current, ticket)).found) live.push(key);
      await active(ticket);
      return live.sort();
    },
    async delete(key) {
      const ticket = epoch;
      return coordinate(async () => {
        const current = await active(ticket);
        const name = await nameFor(key, current);
        const exists = await backend.read(name) !== null;
        await active(ticket);
        if (exists) {
          await backend.write([], [name]);
          ensureEpoch(ticket);
          publish({ type: 'delete', key });
        }
        return exists;
      });
    },
    async clear() {
      const ticket = epoch;
      await coordinate(async () => {
        const current = await active(ticket);
        await active(ticket);
        // Refresh subscribers even if a storage driver fails after a partial deletion.
        try { await deletePrefix(recordsFor(current)); }
        finally { publish({ type: 'clear' }); }
        ensureEpoch(ticket);
      });
    },
    async pruneExpired() {
      const ticket = epoch;
      return coordinate(async () => {
        const current = await active(ticket), expired = [];
        for await (const key of listKeys(current, ticket)) {
          const entry = await expiryOf(key, current, ticket);
          if (!entry.found && entry.expiresAt !== null) expired.push(key);
        }
        await active(ticket);
        await backend.write([], await Promise.all(expired.map(key => nameFor(key, current))));
        ensureEpoch(ticket);
        for (const key of expired) publish({ type: 'delete', key });
        return expired.length;
      });
    },
    subscribe(listener) {
      ensureOpen();
      if (typeof listener !== 'function') throw fail('INVALID_OPTIONS', 'Se requiere un observador.');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      session = null; epoch++; disposed = true;
      emit({ type: 'lock' });
      channel?.close();
      if (storageListener) window.removeEventListener('storage', storageListener);
      localListeners.get(busName)?.delete(localReceive);
      if (!localListeners.get(busName)?.size) localListeners.delete(busName);
      listeners.clear();
      backend.close();
    },
  };
  return Object.freeze(vault);
}
