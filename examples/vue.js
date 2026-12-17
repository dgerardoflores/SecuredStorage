import { createApp, h } from 'vue';
import { useVaultValue } from 'secured-storage/vue';
import { startDemo } from './shared.js';

await startDemo('vue', (vault, element) => {
  const app = createApp({
    setup() {
      const { value, loading, error } = useVaultValue(vault, 'theme');
      return () => {
        const state = { value: value.value, loading: loading.value, error: error.value };
        return h('span', vault.isLocked() ? 'Bóveda bloqueada' : state.loading ? 'Cargando…' :
          state.error ? 'Bóveda bloqueada' : String(state.value ?? 'Sin tema'));
      };
    }
  });
  app.mount(element);
  return () => app.unmount();
});
