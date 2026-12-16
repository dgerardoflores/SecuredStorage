// Shared asynchronous observer for framework adapters.
export function observeVault(vault, key, update) {
  let generation = 0, disposed = false;
  async function refresh() {
    if (disposed) return;
    const ticket = ++generation;
    update({ value: null, loading: true, error: null });
    let value;
    try {
      value = await vault.get(key);
    } catch (error) {
      if (!disposed && ticket === generation) update({ value: null, loading: false, error });
      return;
    }
    if (!disposed && ticket === generation) update({ value, loading: false, error: null });
  }
  const unsubscribe = vault.subscribe(event => {
    if (event.type === 'lock') {
      generation++;
      update({ value: null, loading: false, error: null });
    } else if (event.type === 'unlock' || event.type === 'rotate' || event.type === 'clear' ||
        ((event.type === 'set' || event.type === 'delete') && event.key === key)) {
      void refresh();
    }
  });
  void refresh();
  return {
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true; generation++; unsubscribe();
    }
  };
}
