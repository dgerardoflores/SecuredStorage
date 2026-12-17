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
await vault.initialize(passphrase);
await vault.set('theme', 'dark');
const theme = await vault.get('theme');
vault.lock();
vault.dispose();
```

Use a passphrase supplied by the user. Web Crypto requires HTTPS or localhost. Web Locks are required by default.

[Quickstart](./docs/quickstart-en.md) · [Frameworks](./docs/frameworks.md) · [Vault API](./docs/vault.md) · [Recovery](./docs/resilience.md)

## Español

Almacenamiento cifrado para navegadores con Web Crypto, tipos TypeScript y adaptadores opcionales para React, Vue y Angular.

Instala con `npm install secured-storage`. El ejemplo anterior usa `initialize` para una bóveda nueva. Para una existente, usa `unlock` con la contraseña del usuario.

[Integración](./docs/frameworks.md) · [API de bóveda](./docs/vault.md) · [Recuperación](./docs/resilience.md)

## Bundle size / Tamaño

<!-- bundle-size:start -->
| Entry / Entrada | gzip | Brotli |
| --- | ---: | ---: |
| `secured-storage/modern` | 2.8 KB | 2.6 KB |
| `secured-storage/vault` | 8.6 KB | 7.8 KB |
<!-- bundle-size:end -->

Standalone minified bundles, decimal KB, excluding frameworks. / Bundles minificados independientes, en KB decimales, sin frameworks.

## Security / Seguridad

An unlocked vault is accessible to scripts running in the same origin. Local encryption cannot prevent deletion or rollback by itself.

Una bóveda desbloqueada es accesible a scripts del mismo origen. El cifrado local por sí solo no evita el borrado ni los retrocesos.

[Security guide](./docs/vault-security.md) · [SECURITY.md](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [License](./LICENSE)
