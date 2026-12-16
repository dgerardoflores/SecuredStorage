import test from 'node:test';
import assert from 'node:assert/strict';
import { SecuredStorage } from 'secured-storage/legacy';
import { legacyFixture } from './fixtures/legacy.js';

test('lee 1.x y solo borra claves originales explícitas', () => {
  const data = new Map(legacyFixture('old', { texto: '¡hola! 🌎' }));
  const disk = {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
  const descriptors = ['window', 'localStorage'].map(k => Object.getOwnPropertyDescriptor(globalThis, k));
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    navigator: { userAgent: 'test' }, location: { origin: 'https://example.test' }
  } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: disk });
  try {
    const foreign = 'a'.repeat(32);
    disk.setItem(foreign, 'keep');
    disk.setItem('secured-storage:legacy:index:v1', JSON.stringify([foreign]));
    SecuredStorage.initialize();
    assert.deepEqual(SecuredStorage.get('old'), { texto: '¡hola! 🌎' });
    assert.throws(() => SecuredStorage.set('new', 1), /deshabilitada/);
    assert.throws(() => SecuredStorage.clear(), /claves originales/);
    assert.equal(SecuredStorage.clear(['old']), true);
    assert.equal(SecuredStorage.get('old'), null);
    assert.equal(disk.getItem(foreign), 'keep');
  } finally {
    ['window', 'localStorage'].forEach((k, i) => {
      if (descriptors[i]) Object.defineProperty(globalThis, k, descriptors[i]);
      else delete globalThis[k];
    });
  }
});

test('no crea nuevas claves heredadas', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  try { assert.throws(() => SecuredStorage.initalize(), /solo lectura/); }
  finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});
