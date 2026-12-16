# secured-storage

[English](#english) · [Español](#español)

## English

Encrypted browser storage with Web Crypto. Supports localStorage, sessionStorage and IndexedDB, with optional React, Vue and Angular adapters and TypeScript types.

### Install

```sh
npm install secured-storage
```

### Vault

Create a vault in the browser. Initialize it once with a passphrase supplied by the user. On subsequent visits, use `unlock`.

```js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'my-app', driver: 'indexedDB' });
await vault.initialize(passphrase); // New vault only
await vault.set('theme', 'dark');
const theme = await vault.get('theme');
vault.lock();
await vault.unlock(passphrase);
vault.dispose(); // When the instance is no longer needed
```

The vault supports password rotation, TTL, encrypted backups and change subscriptions. See the [vault guide](./docs/vault.md) for details.

### Frameworks and JavaScript

| Environment | Entry point |
| --- | --- |
| JavaScript / TypeScript | `secured-storage/observe` |
| React 18+ | `secured-storage/react` |
| Vue 3.3+ | `secured-storage/vue` |
| Angular 17+ | `secured-storage/angular` |

See [framework integration](./docs/frameworks.md) and the [English quickstart](./docs/quickstart-en.md). Framework dependencies are optional.

### Other APIs and security

`secured-storage/modern` provides `createSecureStorage` for simpler per-record storage with visible key names. `secured-storage/legacy` is read-only for migrating 1.x data. See [migration](./docs/migration.md) and [storage recovery](./docs/resilience.md).

Use HTTPS or localhost and a strong passphrase. An unlocked vault is accessible to malicious scripts running in the same origin. Local encryption alone cannot prevent deletion or rollback. Read [SECURITY.md](./SECURITY.md) and the [vault security guide](./docs/vault-security.md).

## Español

Almacenamiento cifrado para navegadores con Web Crypto. Compatible con localStorage, sessionStorage e IndexedDB, con adaptadores opcionales para React, Vue y Angular y tipos TypeScript.

### Instalación

```sh
npm install secured-storage
```

### Bóveda

Crea la bóveda en el navegador. Inicialízala una sola vez con una contraseña proporcionada por el usuario. En visitas posteriores, usa `unlock`.

```js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });
await vault.initialize(passphrase); // Solo para una bóveda nueva
await vault.set('tema', 'oscuro');
const tema = await vault.get('tema');
vault.lock();
await vault.unlock(passphrase);
vault.dispose(); // Cuando ya no se necesite la instancia
```

La bóveda admite rotación de contraseña, TTL, copias cifradas y suscripciones a cambios. Consulta la [guía de la bóveda](./docs/vault.md).

### Frameworks y JavaScript

| Entorno | Importación |
| --- | --- |
| JavaScript / TypeScript | `secured-storage/observe` |
| React 18+ | `secured-storage/react` |
| Vue 3.3+ | `secured-storage/vue` |
| Angular 17+ | `secured-storage/angular` |

Consulta la [guía de integración](./docs/frameworks.md) y la [guía rápida en inglés](./docs/quickstart-en.md). Las dependencias de los frameworks son opcionales.

### Otras API y seguridad

`secured-storage/modern` ofrece `createSecureStorage` para almacenar registros individuales con nombres de clave visibles. `secured-storage/legacy` permite leer datos 1.x para migrarlos. Consulta [migración](./docs/migration.md) y [recuperación](./docs/resilience.md).

Usa HTTPS o localhost y una contraseña fuerte. Los scripts maliciosos del mismo origen pueden acceder a una bóveda desbloqueada. El cifrado local por sí solo no impide el borrado ni la restauración de datos antiguos. Lee [SECURITY.md](./SECURITY.md) y la [guía de seguridad](./docs/vault-security.md).

---

[llms.txt](./llms.txt) · [Changelog](./CHANGELOG.md) · [ISC license](./LICENSE)
