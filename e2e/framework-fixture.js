import { createElement, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createApp, h, ref } from 'vue';
import { Injector, runInInjectionContext } from '@angular/core';
import { useVaultValue as useReactValue } from '../dist/react.js';
import { useVaultValue as useVueValue } from '../dist/vue.js';
import { injectVaultSignal } from '../dist/angular.js';

let value = 'inicial';
let switchKey, resolveOther;
const vueKey = ref('key');
const renders = [];
const listeners = new Set();
const vault = {
  async get(key) { return key === 'other' ? new Promise(resolve => { resolveOther = resolve; }) : value; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};
const reactNode = document.body.appendChild(document.createElement('div'));
const vueNode = document.body.appendChild(document.createElement('div'));
reactNode.id = 'react-value';
vueNode.id = 'vue-value';
function ReactView() {
  const [key, setKey] = useState('key');
  switchKey = setKey;
  const state = useReactValue(vault, key);
  renders.push({ key, value: state.value });
  return createElement('span', null, String(state.value));
}
const root = createRoot(reactNode);
root.render(createElement(ReactView));
const app = createApp({
  setup() {
    const state = useVueValue(vault, vueKey);
    return () => h('span', String(state.value.value));
  }
});
app.mount(vueNode);
const injector = Injector.create({ providers: [] });
const angular = runInInjectionContext(injector, () => injectVaultSignal(vault, 'key'));
window.frameworkFixture = {
  set(next) { value = next; for (const fn of listeners) fn({ type: 'set', key: 'key' }); },
  lock() { value = null; for (const fn of listeners) fn({ type: 'lock' }); },
  angularValue() { return angular.value(); },
  switchKey() { flushSync(() => switchKey('other')); return renders.filter(r => r.key === 'other'); },
  resolveOther() { resolveOther('otro'); },
  switchVueKey() { vueKey.value = 'other'; },
  listenerCount() { return listeners.size; },
  dispose() { root.unmount(); app.unmount(); injector.destroy(); }
};
