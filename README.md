# secured-storage

Almacenamiento cifrado para `localStorage` y `sessionStorage` con Web Crypto. Incluye tipos TypeScript y no requiere dependencias de ejecución externas.

## Instalación

```sh
npm install secured-storage
```

## Bóveda con sesiones

Para abrir una sesión, rotar la contraseña y trabajar con IndexedDB, usa la entrada opcional `secured-storage/vault`.

~~~js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });
await vault.initialize(passphrase); // solo al crearla
await vault.set('tema', 'oscuro');
vault.lock();
await vault.unlock(passphrase);
~~~

La [guía de seguridad v4](./docs/vault-security.md) explica la rotación real de claves y los checkpoints externos. La [guía de la bóveda](./docs/vault.md) incluye migración, copias cifradas, TTL, sincronización y adaptadores para React, Vue y Angular.

## API v2

Esta API de compatibilidad conserva nombres visibles. Para nombres privados y rotación real de claves, usa la bóveda v4.

```js
import { createSecureStorage } from 'secured-storage/modern';

// Recibe la contraseña del usuario en tu aplicación.
async function savePreferences(passphrase) {
  const storage = await createSecureStorage({
    namespace: 'mi-app',
    passphrase,
    driver: 'localStorage' // también 'sessionStorage'
  });

  await storage.set('preferencias', { tema: 'oscuro' });
  return storage.get('preferencias');
}
```

La contraseña debe tener al menos 12 caracteres. Usa una frase larga e impredecible y mantenla fuera del código y del almacenamiento web. Ejecuta la API en un navegador con Web Crypto disponible, normalmente bajo HTTPS o en localhost.

#### Métodos v2

| Método | Resultado |
| --- | --- |
| `await storage.set(key, value)` | Guarda un valor JSON. |
| `await storage.get(key)` | Devuelve el valor o `null` si la clave no existe. |
| `await storage.delete(key)` | Devuelve si existía la clave. |
| `await storage.clear()` | Borra los registros del namespace. |

`get` también devuelve `null` si ese fue el valor guardado. Los valores deben ser JSON simples. Se admiten hasta 5 MiB de JSON UTF-8, 64 niveles de profundidad y 100 000 nodos. El navegador puede imponer límites menores.

Las operaciones son asíncronas. Puedes consultar el código de un error con `SecureStorageError`.

```js
import { SecureStorageError } from 'secured-storage';

async function readPreferences(storage) {
  try {
    return await storage.get('preferencias');
  } catch (error) {
    if (error instanceof SecureStorageError) {
      console.error(error.code);
    }
    throw error;
  }
}
```

## IndexedDB

Selecciona `driver: 'indexedDB'` para guardar la bóveda en IndexedDB. La API original sigue usando su almacenamiento habitual.

~~~js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });

// Primera vez
await vault.initialize(passphrase);
await vault.set('perfil', { nombre: 'Ana' });
vault.dispose();

// Al volver a abrir
const reopened = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });
await reopened.unlock(passphrase);
const perfil = await reopened.get('perfil');
reopened.dispose();
~~~

IndexedDB admite lotes transaccionales con `setMany()`. Consulta la [guía de la bóveda](./docs/vault.md) para migrar datos existentes.

## Cuotas y recuperación

Consulta la [guía de almacenamiento](./docs/resilience.md) para diagnosticar cuotas, solicitar persistencia, migrar entre controladores y usar un worker opcional. La [revisión criptográfica interna](./docs/crypto-review.md) documenta controles y riesgos pendientes.

## Seguridad

Cada registro moderno usa AES-256-GCM con sal e IV aleatorios. La clave se deriva de la contraseña mediante PBKDF2-SHA-256 con 600 000 iteraciones. La biblioteca no persiste la contraseña ni las claves derivadas.

La API v2 conserva nombres visibles. La bóveda v4 cifra nombres y expiraciones persistidos. El cifrado local no protege frente a scripts maliciosos en la aplicación, contraseñas débiles o dispositivos comprometidos. Tampoco impide borrar datos o restaurar registros antiguos válidos. Evita almacenar secretos de alto riesgo y consulta [SECURITY.md](./SECURITY.md).

Las escrituras usan Web Locks cuando está disponible. Sin esa API, la coordinación se limita al mismo contexto JavaScript. Usa `requireWebLocks: true` si necesitas rechazar la inicialización cuando no esté disponible. `clear()` puede quedar incompleto si falla el almacenamiento.

## API heredada

La entrada `secured-storage/legacy` permite leer datos 1.x para migrarlos. Las escrituras y la creación de claves heredadas están deshabilitadas. `clear` exige claves originales explícitas y nunca confía en el índice antiguo.

~~~js
import { SecuredStorage } from 'secured-storage/legacy';
import { createSecureVault } from 'secured-storage/vault';

SecuredStorage.initialize(); // solo si ya existen datos 1.x
const vault = await createSecureVault({ namespace: 'mi-app', driver: 'indexedDB' });
await vault.initialize(passphrase); // bóveda nueva
const report = await vault.migrateFrom(SecuredStorage, ['preferencias']);
~~~

Valida la procedencia de los datos 1.x antes de confiar en ellos. La migración conserva el origen. Consulta la [guía de migración](./docs/migration.md).

## Tamaño

La entrada `secured-storage/modern` excluye el código heredado y se distribuye en un archivo. La compilación local mide aproximadamente 2.8 kB con gzip y 2.6 kB con Brotli. La bóveda opcional mide aproximadamente 7.7 kB con gzip y 7.0 kB con Brotli. Los adaptadores añaden entre 0.36 y 0.42 kB con gzip, sin contar los frameworks. La compresión HTTP depende del servidor de la aplicación.

Ejecuta `npm run size` para medir las entradas y `npm run check:size` para comprobar sus límites en CI.

## Desarrollo

```sh
npm ci
npm run build
npm test
npm run test:types
npx playwright install chromium firefox webkit
npm run test:browser
```

Consulta [CHANGELOG.md](./CHANGELOG.md) para ver los cambios. Licencia [ISC](./LICENSE). Las licencias de componentes incluidos figuran en [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
