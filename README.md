# secured-storage

[English](#english) · [Español](#español)

## English

Encrypted browser storage with Web Crypto, TypeScript types and optional React, Vue and Angular adapters.

```sh
npm install secured-storage
```

```js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'my-app', driver: 'indexedDB' });
// Use initialize(passphrase) only for a new vault.
// For an existing vault, use unlock(passphrase).
// Supply passphrase from the user for this new vault.
await vault.initialize(passphrase);
await vault.set('theme', 'dark');
const theme = await vault.get('theme');
vault.lock();
vault.dispose();
```

Use a passphrase supplied by the user. Web Crypto requires HTTPS or localhost. Web Locks are required by default.

[Quickstart](./docs/quickstart-en.md) · [Frameworks](./docs/frameworks.md) · [Vault API](./docs/vault.md) · [Recovery](./docs/resilience.md)

### Use with Storagera

```js
import { createMemoryWebStorage } from '@gerardofloresdev/storagera/web-storage';
import { createStorageraAdapter } from 'secured-storage/storagera';
import { createSecureVault } from 'secured-storage/vault';

// Isolated in-memory example. Reuse the same adapter for the same storage.
const storage = createStorageraAdapter(createMemoryWebStorage());
const vault = await createSecureVault({
  namespace: 'tests', driver: 'custom', storage, requireWebLocks: false
});
await vault.initialize(passphrase);
await vault.set('theme', 'dark');
vault.dispose();
```

Install [Storagera](https://www.npmjs.com/package/@gerardofloresdev/storagera) alongside secured-storage to run this example. The adapter also accepts synchronous Web Storage-compatible instances, including the legacy `Storagera` constructor with `strict: true`. It does not add durability or cross-tab synchronization. Custom vault notifications are limited to instances sharing the same adapter in one module context. For persistent browser storage use the built-in `localStorage`, `sessionStorage` or `indexedDB` drivers. Web Locks are required by default.

## Español

Almacenamiento cifrado para navegadores con Web Crypto, tipos TypeScript y adaptadores opcionales para React, Vue y Angular.

Instala con `npm install secured-storage`. El ejemplo anterior usa `initialize` para una bóveda nueva. Para una existente, usa `unlock` con la contraseña del usuario.

[Integración](./docs/frameworks.md) · [API de bóveda](./docs/vault.md) · [Recuperación](./docs/resilience.md)

### Integración con Storagera

Instala [Storagera](https://www.npmjs.com/package/@gerardofloresdev/storagera) y usa `secured-storage/storagera` para adaptar una instancia síncrona. El ejemplo en inglés muestra una prueba en memoria. Para persistencia en navegador, usa los controladores nativos. El adaptador no garantiza sincronización entre pestañas.

The former `secured-storage/dom-storage` entry remains available for existing imports. New projects should use `secured-storage/storagera`. / La entrada anterior sigue disponible para imports existentes. En proyectos nuevos, usa `secured-storage/storagera`.

## Bundle size / Tamaño

<!-- bundle-size:start -->
| Entry / Entrada | gzip | Brotli |
| --- | ---: | ---: |
| `secured-storage/modern` | 2.8 KB | 2.6 KB |
| `secured-storage/vault` | 8.7 KB | 7.9 KB |
<!-- bundle-size:end -->

Standalone minified bundles, decimal KB, excluding frameworks. / Bundles minificados independientes, en KB decimales, sin frameworks.

## Security / Seguridad

An unlocked vault is accessible to scripts running in the same origin. Local encryption cannot prevent deletion or rollback by itself.

Una bóveda desbloqueada es accesible a scripts del mismo origen. El cifrado local por sí solo no evita el borrado ni los retrocesos.

[Security guide](./docs/vault-security.md) · [SECURITY.md](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [License](./LICENSE)
