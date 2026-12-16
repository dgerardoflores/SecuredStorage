import test from 'node:test';
import assert from 'node:assert/strict';
import { effectScope, ref } from 'vue';
import { Injector, runInInjectionContext } from '@angular/core';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { useVaultValue as useVueValue } from 'secured-storage/vue';
import { useVaultValue as useReactValue } from 'secured-storage/react';
import { injectVaultSignal } from 'secured-storage/angular';

function fixture() {
  const listeners = new Set();
  return {
    listeners,
    async get(key) { return key; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
}

test('Vue cambia de clave y libera el scope', async () => {
  const vault = fixture(), key = ref('a'), scope = effectScope();
  const state = scope.run(() => useVueValue(vault, key));
  await Promise.resolve();
  assert.equal(state.value.value, 'a');
  key.value = 'b';
  assert.equal(state.value.value, null);
  await Promise.resolve();
  assert.equal(state.value.value, 'b');
  assert.equal(vault.listeners.size, 1);
  scope.stop();
  assert.equal(vault.listeners.size, 0);
});

test('Angular libera la suscripción al destruir el inyector', async () => {
  const vault = fixture(), injector = Injector.create({ providers: [] });
  const state = runInInjectionContext(injector, () => injectVaultSignal(vault, 'a'));
  await Promise.resolve();
  assert.equal(state.value(), 'a');
  assert.equal(vault.listeners.size, 1);
  injector.destroy();
  assert.equal(vault.listeners.size, 0);
});

test('React puede renderizar en servidor sin abrir suscripciones', () => {
  const vault = fixture();
  function View() {
    const state = useReactValue(vault, 'a');
    return createElement('span', null, state.loading ? 'loading' : state.value);
  }
  assert.equal(renderToString(createElement(View)), '<span>loading</span>');
  assert.equal(vault.listeners.size, 0);
});
