# Storagera integration / Integración con Storagera

Install `@gerardofloresdev/storagera` alongside `secured-storage`. The example uses an in-memory store. / Instala ambos paquetes. El ejemplo usa memoria.

```js
import { createMemoryWebStorage } from '@gerardofloresdev/storagera/web-storage';
import { createStorageraAdapter } from 'secured-storage/storagera';
import { createSecureVault } from 'secured-storage/vault';

async function initializeTestVault(passphrase) {
  const storage = createStorageraAdapter(createMemoryWebStorage());
  const vault = await createSecureVault({
    namespace: 'test', driver: 'custom', storage, requireWebLocks: false
  });
  try {
    await vault.initialize(passphrase);
    await vault.set('theme', 'dark');
  } finally { vault.dispose(); }
}
```

Supply a user-provided passphrase. The in-memory adapter does not persist or synchronize across tabs. For persistent browser storage, use a built-in driver and keep Web Locks enabled.

Usa una contraseña proporcionada por el usuario. El adaptador en memoria no persiste ni sincroniza entre pestañas. Para persistencia en el navegador, usa un controlador integrado y mantén Web Locks habilitado.
