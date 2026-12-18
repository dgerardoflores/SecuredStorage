# Secured Storage

Encrypted browser storage and vaults using Web Crypto.

Almacenamiento y bóvedas cifradas para el navegador con Web Crypto.

[npm](https://www.npmjs.com/package/secured-storage) · [GitHub](https://github.com/dgerardoflores/secured-storage)

## Installation / Instalación

```sh
pnpm add secured-storage
```

## Quick Start / Inicio rápido

For a new vault / Para una bóveda nueva

```js
import { createSecureVault } from 'secured-storage/vault';

async function initializeNewVault(passphrase) {
  const vault = await createSecureVault({ namespace: 'my-app', driver: 'indexedDB' });
  try {
    await vault.initialize(passphrase);
    await vault.set('theme', 'dark');
    return await vault.get('theme');
  } finally { vault.dispose(); }
}
```

For an existing vault use `unlock`. / Para una bóveda existente usa `unlock`.

## Features / Funciones

- IndexedDB, localStorage and sessionStorage drivers. / Controladores para IndexedDB, localStorage y sessionStorage.
- Key rotation, TTL and batch operations. / Rotación de claves, TTL y operaciones por lotes.
- Optional React, Vue, Angular and Storagera adapters. / Adaptadores opcionales para React, Vue, Angular y Storagera.

## Notes / Notas

Use a user-provided passphrase. Web Crypto requires a secure context; Web Locks are required by default. An unlocked vault is accessible to same-origin scripts. / Usa una contraseña del usuario. Web Crypto requiere un contexto seguro y Web Locks está habilitado por defecto. Los scripts del mismo origen pueden acceder a una bóveda desbloqueada.

## Documentation / Documentación

[Quickstart](docs/quickstart-en.md) · [Vault API](docs/vault.md) · [Frameworks](docs/frameworks.md) · [Storagera](docs/storagera.md) · [Security](docs/vault-security.md) · [Recovery](docs/resilience.md)

## Bundle size / Tamaño

<!-- bundle-size:start -->
| Entry / Entrada | gzip | Brotli |
| --- | ---: | ---: |
| `secured-storage/modern` | 2.8 KB | 2.6 KB |
| `secured-storage/vault` | 9.1 KB | 8.3 KB |
<!-- bundle-size:end -->

Standalone minified bundles, excluding frameworks. / Bundles minificados independientes, sin frameworks.

## Development / Desarrollo

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run test:types
```

## License / Licencia

ISC. See [LICENSE](LICENSE).
